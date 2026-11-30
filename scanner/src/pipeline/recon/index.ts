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
import { dnsx } from "./dnsx"
import { naabu } from "./naabu"
import { nmap } from "./nmap"
import { registrarPortasSensiveis } from "./portas"
import { subfinder } from "./subfinder"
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

export async function etapaRecon(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)
  await emitirEvento(scanId, {
    type: "step.started",
    step: "recon",
    message: `Reconhecimento de ${ctx.alvo}…`,
  })
  await salvarStats(ctx, 1)

  const alvoId = await upsertAsset(scanId, tipoDoAlvo(ctx.alvo), ctx.alvo, null, {
    alvo: true,
  })
  await registrarObservacao(
    scanId,
    alvoId,
    "escopo",
    `Alvo do scan: ${ctx.alvo}`,
    { alvo: ctx.alvo, modo: config.scanMode, intensidade: ctx.scan.intensity }
  )

  await subfinder(ctx, alvoId)
  await dnsx(ctx, alvoId)
  await naabu(ctx, alvoId)
  await nmap(ctx, alvoId)
  await registrarPortasSensiveis(ctx)

  await registrarCoverage(scanId, "recon", "tested", "Recon de DNS, portas e serviços executado.")
  await emitirEvento(scanId, {
    type: "step.completed",
    step: "recon",
    message: `Recon concluído: ${ctx.hosts.size} host(s), ${ctx.portas.length} porta(s).`,
  })
  await salvarStats(ctx, 1)
}

