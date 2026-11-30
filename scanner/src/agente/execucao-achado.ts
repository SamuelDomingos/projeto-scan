import { urlEmEscopo } from "../guard"
import type { Contexto } from "../pipeline"
import { type AcaoAchado, type AcaoFim, type EstadoAgente, texto } from "./tipos"
import { validarSeveridade } from "./validacao"

const MAX_ACHADOS_AGENTE = 5

export async function executarAcaoAchado(
  ctx: Contexto,
  acao: AcaoAchado,
  estado: EstadoAgente
): Promise<string> {
  if (!acao.titulo || !acao.severidade || !acao.url) {
    return "ERRO: achado precisa de título, severidade e URL."
  }
  if (!urlEmEscopo(acao.url, ctx)) return "ERRO: URL do achado fora do escopo."
  const severidade = validarSeveridade(acao.severidade)
  if (!severidade) return "ERRO: severidade inválida."
  if (estado.achados.length >= MAX_ACHADOS_AGENTE) {
    return "ERRO: teto de achados do agente atingido."
  }

  const evidencia = texto(acao.evidencia, 1_000)
  if (!evidencia) return "ERRO: evidência obrigatória (trecho real da rodada)."

  estado.achados.push({
    tool: "agente-ia",
    title: texto(acao.titulo, 200),
    severity: severidade,
    cwe: texto(acao.cwe, 20) || null,
    url: texto(acao.url, 500),
    asset: null,
    description: texto(acao.descricao, 1_000) || null,
    evidence: evidencia,
    reproduction: null,
    remediation: null,
  })

  return `achado registrado: ${acao.titulo} (${acao.severidade}) em ${acao.url}`
}

export async function executarAcaoFim(
  acao: AcaoFim,
  estado: EstadoAgente
): Promise<string> {
  const motivo = texto(acao.motivo, 300) || "finalizado pelo agente"
  if (acao.sucesso === false) {
    return `fim (falha): ${motivo}`
  }
  return `fim (sucesso): ${motivo}`
}
