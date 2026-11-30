import { readFile } from "node:fs/promises"
import net from "node:net"
import { join } from "node:path"

import { normalizarHost } from "../../guard"

import { checarCancelamento } from "../../cancel"
import { config } from "../../config"
import { emitirEvento } from "../../events"
import {
  registrarCoverage,
  registrarEvidence,
  registrarObservacao,
  upsertAsset,
} from "../../graph"
import { gravarFinding } from "../../ai-steps"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import { montarReproducao } from "../../repro"
import { lerNmap } from "./portas"
import { MAX_HOSTS, PORTAS_SENSIVEIS, type Contexto, type Porta, type Severidade } from "../contexto"
import {
  ehDominio,
  hostEmEscopo,
  limitar,
  salvarStats,
  tipoDoAlvo,
  arquivoDeEntrada,
  comProxy,
  limparAnsi,
  pularSemProxy,
  lerLinhas,
} from "../util"

export async function nmap(ctx: Contexto, alvoId: string): Promise<void> {
  const { scanId } = ctx

  if (await pularSemProxy(ctx, "nmap", "nmap")) return

  if (!(await ferramentaDisponivel("nmap"))) {
    await registrarCoverage(scanId, "nmap", "skipped", "Binário nmap ausente.", alvoId)
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "nmap",
      message: "nmap não está instalado; seguindo sem fingerprint de serviço.",
      severity: "warn",
    })
    return
  }

  const entrada = await arquivoDeEntrada(
    ctx.diretorio,
    "nmap-hosts.txt",
    limitar([...ctx.hosts], MAX_HOSTS)
  )
  const saida = join(ctx.diretorio, "nmap.xml")
  const portasDescobertas = [...new Set(ctx.portas.map((item) => item.porta))].sort(
    (a, b) => a - b
  )

  const args = [
    "-iL",
    entrada,
    "-sV",
    "-Pn",
    "-T4",
    "-n",
    ...(portasDescobertas.length > 0
      ? ["-p", portasDescobertas.join(",")]
      : ["--top-ports", "100"]),
    "--max-retries",
    "1",
    "--version-light",
    "--host-timeout",
    "60s",
    "-oX",
    saida,
  ]

  await emitirEvento(scanId, {
    type: "step.started",
    step: "nmap",
    message:
      portasDescobertas.length > 0
        ? `Identificando serviços nas portas encontradas pelo naabu (${portasDescobertas.join(", ")})…`
        : "Varrendo as 100 portas TCP mais comuns com nmap…",
  })

  const resultado = await executarFerramenta({
    scanId,
    tool: "nmap",
    args,
    timeoutMs: config.toolTimeoutMs,
  })

  const portas = await lerNmap(saida)
  const mescladas = new Map<string, Porta>()

  for (const porta of ctx.portas) {
    mescladas.set(`${porta.host}:${porta.porta}`, porta)
  }

  for (const porta of portas) {
    const chave = `${porta.host}:${porta.porta}`
    mescladas.set(chave, porta)

    const hostId = await upsertAsset(scanId, tipoDoAlvo(porta.host), porta.host, alvoId, {
      fonte: "nmap",
    })
    await upsertAsset(scanId, "PORT", chave, hostId, {
      host: porta.host,
      porta: porta.porta,
      servico: porta.servico,
      produto: porta.produto ?? null,
      fonte: "nmap",
    })
  }

  ctx.portas = [...mescladas.values()]
  ctx.stats.portasAbertas = ctx.portas.length

  // Portas não padrão precisam virar URL com :porta, senão httpx/checks
  // assumem 80/443 e o alvo "não responde".
  for (const porta of ctx.portas) {
    // naabu/nmap devolvem o IP; o alvo pode ser um hostname de lab.
    const host = hostEmEscopo(porta.host, ctx) ? porta.host : ctx.alvo
    if (!hostEmEscopo(host, ctx)) continue

    if (porta.porta === 80) {
      ctx.urls.add(`http://${host}`)
      ctx.vivos.add(host)
    } else if (porta.porta === 443) {
      ctx.urls.add(`https://${host}`)
      ctx.vivos.add(host)
    } else if ([3000, 5000, 8000, 8008, 8080, 8081, 8888, 9090].includes(porta.porta)) {
      ctx.urls.add(`http://${host}:${porta.porta}`)
      ctx.vivos.add(host)
    } else if ([8443, 9443].includes(porta.porta)) {
      ctx.urls.add(`https://${host}:${porta.porta}`)
      ctx.vivos.add(host)
    }
  }

  await registrarObservacao(
    scanId,
    alvoId,
    "nmap",
    `${portas.length} porta(s) com serviço identificado.`,
    { portas: limitar(portas, 50) }
  )
  await registrarCoverage(
    scanId,
    "nmap",
    "tested",
    `${portas.length} porta(s) analisadas com -sV.`,
    alvoId
  )

  await emitirEvento(scanId, {
    type: resultado.status === "OK" ? "step.completed" : "step.warn",
    step: "nmap",
    message:
      portas.length > 0
        ? `${portas.length} porta(s) aberta(s): ${portas
            .slice(0, 8)
            .map((item) => `${item.host}:${item.porta}/${item.servico}`)
            .join(", ")}${portas.length > 8 ? "…" : ""}`
        : resultado.status === "OK"
          ? "Nenhuma porta aberta entre as 100 mais comuns."
          : `nmap terminou com status ${resultado.status}.`,
    severity: resultado.status === "OK" ? null : "warn",
    metadata: { portas: portas.slice(0, 50) },
  })

  await salvarStats(ctx, 1)
}

/** Achados informativos para serviços sensíveis expostos na rede. */
