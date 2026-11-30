import { randomBytes } from "node:crypto"

import { gravarFinding } from "../ai-steps"
import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage, registrarEvidence } from "../graph"
import { urlEmEscopo } from "../guard"
import { requisitar } from "../http"
import { montarReproducao } from "../repro"
import { executarFerramenta, ferramentaDisponivel } from "../runner"
import type { Contexto } from "../pipeline"
import {
  MARCADOR_NEGADO,
  MARCADOR_TOKEN,
  MAX_ALVOS_DOM,
  MAX_ALVOS_IDOR,
  MAX_FORMULARIOS_CSRF,
  MAX_UPLOADS,
  MAX_ARMAZENADO,
  NOME_OBJETO,
  PARAMETRO_OBJETO,
  SINAL_DE_DADOS,
  TIMEOUT,
  autorizado,
  segredo,
} from "./comum"

import { checarCsrf } from "./csrf"
import { checarIdor } from "./idor"
import { checarNegocio } from "./negocio"
import { checarSupabase } from "./supabase"
import { checarUpload } from "./upload"
import { checarArmazenado, checarDomXss } from "./xss"

// ---------------------------------------------------------------------------
// Etapa
// ---------------------------------------------------------------------------

export async function etapaAcesso(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  if (!autorizado(ctx)) {
    await registrarCoverage(scanId, "acesso", "skipped", "exige aggressive + authorizationExploit")
    return
  }

  await emitirEvento(scanId, {
    type: "step.started",
    step: "acesso",
    message: "Checagens de acesso: CSRF, IDOR (2 contas), upload e XSS DOM/armazenado…",
  })
  await salvarEtapa(ctx)

  await checarCsrf(ctx)
  await checarIdor(ctx)
  await checarUpload(ctx)
  await checarDomXss(ctx)
  await checarArmazenado(ctx)
  await checarSupabase(ctx)
  await checarNegocio(ctx)

  await emitirEvento(scanId, {
    type: "step.completed",
    step: "acesso",
    message: "Checagens de acesso concluídas.",
  })
}

export async function salvarEtapa(ctx: Contexto): Promise<void> {
  // Marcador local: mantém a etapa visível no feed sem importar o pipeline.
  await registrarCoverage(ctx.scanId, "acesso", "tested", "etapa executada")
}
