import type { FindingInput } from "../db"
import { registrarEvidence } from "../graph"
import { gravarFinding } from "../ai-steps"
import { urlEmEscopo } from "../guard"
import type { OpcoesHttp, RespostaHttp } from "../http"
import type { Contexto } from "../pipeline"

export const TIME_CHECK = 8_000
export const MAX_REQ_PASSIVAS = 40
export const MAX_REQ_ATIVAS = 150

export type Buscar = (url: string, opcoes?: OpcoesHttp) => Promise<RespostaHttp | null>

export function limitar<T>(itens: T[], maximo: number): T[] {
  return itens.slice(0, Math.max(0, maximo))
}

export function intensidade(ctx: Contexto): string {
  return (ctx.scan.intensity || "").toLowerCase()
}

function temParametros(url: string): boolean {
  try {
    return [...new URL(url).searchParams.keys()].length > 0
  } catch {
    return false
  }
}

export function primeiroParametro(url: string): string | null {
  try {
    return [...new URL(url).searchParams.keys()][0] ?? null
  } catch {
    return null
  }
}

export function urlsComParametros(ctx: Contexto): string[] {
  return [...new Set([...ctx.urlsComParametros, ...[...ctx.urls].filter(temParametros)])]
    .filter((url) => urlEmEscopo(url, ctx))
    .sort()
}

/** Acrescenta parâmetro sem normalizar o valor: necessário para CRLF/LFI. */
export function urlComValorBruto(url: string, nome: string, valorBruto: string): string {
  const base = url.split("#")[0] ?? url
  const separador = base.includes("?") ? "&" : "?"
  return `${base}${separador}${encodeURIComponent(nome)}=${valorBruto}`
}

export function trechoResposta(resposta: RespostaHttp, limite = 1_200): string {
  const headers = Object.entries(resposta.headers)
    .slice(0, 15)
    .map(([chave, valor]) => `${chave}: ${valor}`)
    .join("\n")
  return `HTTP ${resposta.status} ${resposta.url}\n${headers}\n\n${resposta.body.slice(0, limite)}`
}

export function criarOrcamento(limite: number): { consumir: () => boolean } {
  let restante = limite
  return {
    consumir: () => {
      if (restante <= 0) return false
      restante -= 1
      return true
    },
  }
}

export async function criarAchado(
  ctx: Contexto,
  finding: FindingInput,
  evidencia: string
): Promise<void> {
  // Triagem de falso positivo (falha aberto) antes de gravar o achado.
  // Checagens passam a evidência fora do FindingInput; a IA precisa dela.
  const findingId = await gravarFinding(ctx, {
    ...finding,
    evidence: finding.evidence ?? evidencia.slice(0, 4_000),
  })
  if (!findingId) return
  await registrarEvidence(ctx.scanId, "HTTP", evidencia.slice(0, 20_000), findingId)
  ctx.stats.achados += 1
}
