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

export async function naabu(ctx: Contexto, alvoId: string): Promise<void> {
  const { scanId } = ctx

  if (!(await ferramentaDisponivel("naabu"))) {
    await registrarCoverage(scanId, "naabu", "skipped", "Binário naabu ausente.", alvoId)
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "naabu",
      message: "naabu não está instalado; descoberta de portas seguirá só com o nmap.",
      severity: "warn",
    })
    return
  }

  const entrada = await arquivoDeEntrada(
    ctx.diretorio,
    "naabu-hosts.txt",
    limitar([...ctx.hosts], MAX_HOSTS)
  )

  const resultado = await executarFerramenta({
    scanId,
    tool: "naabu",
    args: comProxy(
      "naabu",
      [
        "-l",
        entrada,
        "-p",
        "21,22,25,53,80,110,143,443,445,587,993,995,3000,3306,3389,5000,5432,6379,8000,8080,8081,8443,8888,9090,9200,27017",
        "-silent",
        "-rate",
        "1000",
        "-timeout",
        "2",
        "-Pn",
      ],
      ctx
    ),
    timeoutMs: config.toolTimeoutMs,
  })

  const registrados = new Set<string>()

  for (const linha of limparAnsi(resultado.stdout).split(/\r?\n/)) {
    const casamento = /^(.+):(\d{1,5})$/.exec(linha.trim())
    if (!casamento) continue
    const host = normalizarHost(casamento[1] ?? "")
    const porta = Number(casamento[2])
    if (!host || !Number.isFinite(porta)) continue

    const chave = `${host}:${porta}`
    if (registrados.has(chave)) continue
    registrados.add(chave)

    const hostId = await upsertAsset(scanId, tipoDoAlvo(host), host, alvoId, {
      fonte: "naabu",
    })
    await upsertAsset(scanId, "PORT", chave, hostId, {
      host,
      porta,
      fonte: "naabu",
    })
    ctx.portas.push({ host, porta, servico: "desconhecido" })
  }

  ctx.stats.portasAbertas = ctx.portas.length
  await registrarObservacao(
    scanId,
    alvoId,
    "naabu",
    `${registrados.size} porta(s) abertas nas 100 mais comuns.`,
    { amostra: limitar([...registrados], 50) }
  )
  await registrarCoverage(
    scanId,
    "naabu",
    "tested",
    `${registrados.size} porta(s) observadas.`,
    alvoId
  )
  await emitirEvento(scanId, {
    type: resultado.status === "OK" ? "step.completed" : "step.warn",
    step: "naabu",
    message:
      resultado.status === "OK"
        ? `${registrados.size} porta(s) abertas encontradas pelo naabu.`
        : `naabu terminou com status ${resultado.status}.`,
    severity: resultado.status === "OK" ? null : "warn",
  })
  await salvarStats(ctx, 1)
}

