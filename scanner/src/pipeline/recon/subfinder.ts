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

export async function subfinder(ctx: Contexto, alvoId: string): Promise<void> {
  const { scanId } = ctx

  if (await pularSemProxy(ctx, "subfinder", "subfinder")) return

  if (!ehDominio(ctx.alvo)) {
    await registrarCoverage(
      scanId,
      "subfinder",
      "skipped",
      "Alvo é host específico; enumeração de subdomínios não se aplica.",
      alvoId
    )
    await emitirEvento(scanId, {
      type: "step.info",
      step: "subfinder",
      message: "Alvo é um host específico; enumeração de subdomínios ignorada.",
    })
    return
  }

  if (!(await ferramentaDisponivel("subfinder"))) {
    await registrarCoverage(scanId, "subfinder", "skipped", "Binário subfinder ausente.", alvoId)
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "subfinder",
      message: "subfinder não está instalado; seguindo só com o alvo.",
      severity: "warn",
    })
    return
  }

  const resultado = await executarFerramenta({
    scanId,
    tool: "subfinder",
    args: ["-d", ctx.alvo, "-silent", "-all", "-timeout", "10"],
    timeoutMs: config.toolTimeoutMs,
  })

  for (const linha of resultado.stdout.split(/\r?\n/)) {
    const host = normalizarHost(linha)
    if (!host) continue
    ctx.hosts.add(host)
    await upsertAsset(scanId, "SUBDOMAIN", host, alvoId, { fonte: "subfinder" })
  }

  ctx.stats.subdominios = Math.max(0, ctx.hosts.size - 1)
  await registrarObservacao(
    scanId,
    alvoId,
    "subfinder",
    `${ctx.stats.subdominios} subdomínio(s) encontrados.`,
    { amostra: limitar([...ctx.hosts].filter((host) => host !== ctx.alvo), 50) }
  )

  await emitirEvento(scanId, {
    type: resultado.status === "OK" ? "step.completed" : "step.warn",
    step: "subfinder",
    message:
      resultado.status === "OK"
        ? `${ctx.stats.subdominios} subdomínio(s) encontrados.`
        : `subfinder terminou com status ${resultado.status}; seguindo com ${ctx.hosts.size} host(s).`,
    severity: resultado.status === "OK" ? null : "warn",
  })
  await salvarStats(ctx, 1)
}

