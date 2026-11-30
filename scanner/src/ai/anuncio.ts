import { extrairJson, iaDisponivel, pedirIa } from "../ai"
import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import {
  atualizarHipotese,
  criarHipotese,
  criarLinkAchados,
  listarFindings,
  registrarCoverage,
  registrarFinding,
  registrarObservacao,
} from "../graph"
import { urlEmEscopo } from "../guard"
import { montarReproducao } from "../repro"
import type { Contexto } from "../pipeline"
import type { FindingInput } from "../db"
import {
  FERRAMENTAS_FORA_DA_TRIAGEM,
  LIMITE_CADEIAS_IA,
  LIMITE_TRIAGENS,
  SISTEMA_REVISOR,
  lerCobertura,
  limitarTexto,
} from "./comum"
import { tecnicasPendentes } from "../tecnicas"

export function statusIa(): string {
  return iaDisponivel() ? "disponível" : "não configurada"
}

/** Exportado para o pipeline avisar no início do scan (evento único). */
export async function anunciarIa(ctx: Contexto): Promise<void> {
  await emitirEvento(ctx.scanId, {
    type: "step.info",
    step: "ai",
    message: iaDisponivel()
      ? "IA ligada: planejador, triagem de falsos positivos, hipóteses, cadeias e passos de reprodução ativos."
      : "IA não configurada (AI_BASE_URL/AI_API_KEY): pipeline roda só com regras fixas.",
    severity: iaDisponivel() ? undefined : "warn",
  })
}

