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

export async function dnsx(ctx: Contexto, alvoId: string): Promise<void> {
  const { scanId } = ctx

  if (await pularSemProxy(ctx, "dnsx", "dnsx")) return

  if (!(await ferramentaDisponivel("dnsx"))) {
    await registrarCoverage(scanId, "dnsx", "skipped", "Binário dnsx ausente.", alvoId)
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "dnsx",
      message: "dnsx não está instalado; resolução DNS será feita só pelo sistema.",
      severity: "warn",
    })
    return
  }

  const entrada = await arquivoDeEntrada(
    ctx.diretorio,
    "hosts.txt",
    limitar([...ctx.hosts], MAX_HOSTS)
  )

  const resultado = await executarFerramenta({
    scanId,
    tool: "dnsx",
    args: ["-l", entrada, "-silent", "-a", "-resp"],
    timeoutMs: config.toolTimeoutMs,
  })

  const resolvidos = new Map<string, string[]>()

  for (const linha of resultado.stdout.split(/\r?\n/)) {
    const casamento = /^(\S+)\s+\[A\]\s+\[([^\]]+)\]/.exec(linha.trim())
    if (!casamento) continue
    const host = normalizarHost(casamento[1] ?? "")
    const enderecos = (casamento[2] ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
    if (!host || enderecos.length === 0) continue

    resolvidos.set(host, enderecos)
    const hostId = await upsertAsset(scanId, tipoDoAlvo(host), host, alvoId, {
      fonte: "dnsx",
    })

    for (const endereco of enderecos) {
      if (!net.isIP(endereco)) continue
      await upsertAsset(scanId, "IP", endereco, hostId, { fonte: "dnsx", host })
    }
  }

  await registrarObservacao(
    scanId,
    alvoId,
    "dnsx",
    `${resolvidos.size} host(s) com registro A.`,
    {
      amostra: limitar(
        [...resolvidos.entries()].map(([host, enderecos]) => ({ host, enderecos })),
        50
      ),
    }
  )
  await registrarCoverage(
    scanId,
    "dnsx",
    "tested",
    `${resolvidos.size} host(s) resolvidos.`,
    alvoId
  )
  await emitirEvento(scanId, {
    type: resultado.status === "OK" ? "step.completed" : "step.warn",
    step: "dnsx",
    message:
      resultado.status === "OK"
        ? `${resolvidos.size} host(s) com registro A.`
        : `dnsx terminou com status ${resultado.status}.`,
    severity: resultado.status === "OK" ? null : "warn",
  })
}

