import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import { gravarFinding, reproducaoIa } from "../../ai-steps"
import { checarCancelamento } from "../../cancel"
import { config } from "../../config"
import { emitirEvento } from "../../events"
import {
  atualizarHipotese,
  criarHipotese,
  registrarCoverage,
  registrarEvidence,
  upsertAsset,
} from "../../graph"
import { urlEmEscopo } from "../../guard"
import { requisitar } from "../../http"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import { dastCommix } from "./commix"
import { dastDalfox } from "./dalfox"
import { dastHtmlInjection } from "./html-injection"
import { dastSqlmap } from "./sqlmap"
import { MAX_ALVOS_DAST, MAX_ALVOS_POST, type Contexto, type AlvoDast } from "../contexto"
import {
  cookieDoAlvo,
  comProxy,
  hostDoUrl,
  comandoExecutado,
  lerLinhas,
  limparAnsi,
  salvarStats,
  tipoDoAlvo,
  limitar,
  parametrosDoUrl,
  temParametros,
} from "../util"

export function pontuarDast(url: string): number {
  let pontos = 0

  try {
    const parsed = new URL(url)
    const caminho = parsed.pathname.toLowerCase()

    if (caminho.includes("/rest/") || caminho.includes("/api/")) pontos += 60
    if (caminho.includes("search") || caminho.includes("product")) pontos += 40

    const relevantes = [
      "q",
      "search",
      "id",
      "cat",
      "artist",
      "product",
      "category",
      "user",
      "email",
      "pass",
    ]
    const antiRelevantes = ["redirect", "url", "next", "to", "return", "continue", "dest"]

    for (const nome of parsed.searchParams.keys()) {
      const chave = nome.toLowerCase()
      if (relevantes.includes(chave)) pontos += 50
      if (antiRelevantes.includes(chave)) pontos -= 40
    }
  } catch {
    return 0
  }

  return pontos
}

/**
 * SPAs expõem endpoints de API apenas no bundle JS. Lê até 10 scripts e
 * extrai caminhos /rest, /api e /vN para alimentar nuclei/DAST.
 */
export async function etapaDast(
  ctx: Contexto,
  alvosForcados?: string[]
): Promise<void> {
  const { scanId, scan } = ctx
  await checarCancelamento(scanId)
  const intensidade = (scan.intensity || "").toLowerCase()

  const motivo =
    intensidade !== "aggressive"
      ? `Intensidade "${scan.intensity}" não permite DAST (exige aggressive).`
      : !scan.authorizationExploit
        ? "Exploração ativa não autorizada para este scan (authorizationExploit=false)."
        : !scan.authorizationConfirmed
          ? "Autorização escrita não confirmada; DAST bloqueado."
          : null

  if (motivo) {
    await registrarCoverage(scanId, "dast", "skipped", motivo)
    await emitirEvento(scanId, {
      type: "step.info",
      step: "dast",
      message: `Teste ativo pulado: ${motivo}`,
      severity: "warn",
    })
    return
  }

  const candidatos = alvosForcados && alvosForcados.length > 0
    ? [...new Set(alvosForcados)]
    : [...new Set([...ctx.urlsComParametros, ...[...ctx.urls].filter(temParametros)])]

  const foraDoEscopo = candidatos.filter((url) => !urlEmEscopo(url, ctx))

  // Planejador IA: hosts a ignorar, ordem de prioridade e teto de alvos.
  const ignorados = (url: string): boolean => {
    try {
      return ctx.hostsIgnorados.has(new URL(url).hostname.toLowerCase())
    } catch {
      return false
    }
  }
  const prioridade = new Map(ctx.urlDast.map((url, indice) => [url, indice] as const))

  const elegiveis = candidatos
    .filter((url) => urlEmEscopo(url, ctx))
    .sort((a, b) => a.localeCompare(b))

  // Ordem estável: sem prioridade da IA, o desempate é a URL (determinístico).
  const alvos = limitar(
    elegiveis.sort(
      (a, b) =>
        (prioridade.get(a) ?? 999) - (prioridade.get(b) ?? 999) ||
        pontuarDast(b) - pontuarDast(a) ||
        a.localeCompare(b)
    ),
    ctx.maxAlvosDast
  )

  // Formulários POST: mesmo teto por rodada, corpo urlencoded com --data.
  const alvosPost: AlvoDast[] = limitar(
    ctx.formulariosPost
      .filter((form) => urlEmEscopo(form.action, ctx))
      .sort(
        (a, b) =>
          (prioridade.get(a.action) ?? 999) - (prioridade.get(b.action) ?? 999) ||
          pontuarDast(b.action) - pontuarDast(a.action) ||
          a.action.localeCompare(b.action)
      ),
    MAX_ALVOS_POST
  ).map((form) => ({ url: form.action, data: form.data }))

  const alvosGet: AlvoDast[] = alvos.map((url) => ({ url }))

  if (foraDoEscopo.length > 0) {
    await emitirEvento(scanId, {
      type: "step.info",
      step: "dast",
      message: `${foraDoEscopo.length} URL(s) de terceiros ignorada(s) pelo escopo.`,
      severity: "warn",
    })
  }

  if (alvos.length === 0 && alvosPost.length === 0) {
    await registrarCoverage(
      scanId,
      "dast",
      "skipped",
      "Nenhuma URL com parâmetro ou formulário descoberto."
    )
    await emitirEvento(scanId, {
      type: "step.info",
      step: "dast",
      message: "Teste ativo pulado: nenhuma URL com parâmetro nem formulário.",
    })
    return
  }

  await emitirEvento(scanId, {
    type: "step.started",
    step: "dast",
    message: `Teste ativo autorizado em ${alvos.length} URL(s) com parâmetros e ${alvosPost.length} formulário(s) POST (rate mínimo).`,
  })
  await salvarStats(ctx, 6)

  await dastSqlmap(ctx, [...alvosGet, ...alvosPost])
  await dastDalfox(ctx, [...alvosGet, ...alvosPost])
  await dastHtmlInjection(ctx, limitar(alvos, 3))
  if (alvosPost.length > 0) {
    await registrarCoverage(
      scanId,
      "html-injection",
      "skipped",
      "HTML Injection cobre só GET; formulário POST fica para sqlmap/dalfox/commix"
    )
  }
  await dastCommix(ctx, [...alvosGet, ...alvosPost])

  await salvarStats(ctx, 6)
}

/**
 * Só considera SQLi confirmada quando o sqlmap declara o ponto de injeção.
 * A saída contém frases negativas ("does not seem to be injectable") que
 * faziam o regex simples marcar falso positivo.
 */
