import { writeFile } from "node:fs/promises"
import { join } from "node:path"

import { extrairJson, iaDisponivel, pedirIa } from "../ai"
import { cookieJar, rodarAgente } from "../agente"
import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage, registrarEvidence, registrarObservacao } from "../graph"
import { urlEmEscopo } from "../guard"
import { requisitar, type RespostaHttp } from "../http"
import { montarReproducao } from "../repro"
import type { Contexto } from "../pipeline"

import { MAX_TENTATIVAS, PARES_PADRAO, TIMEOUT } from "./constantes"
import { loginComAgente } from "./agente"
import { paginasCandidatas, tentarEmPaginas } from "./deterministico"
export async function sessaoAtiva(ctx: Contexto, url?: string): Promise<boolean> {
  if (!ctx.cookie) return false
  const base = url ?? `http://${ctx.cookieHost ?? ctx.alvo}/`

  const resposta = await requisitar(base, {
    headers: { cookie: ctx.cookie },
    seguirRedirect: true,
    timeoutMs: TIMEOUT,
  })
  if (!resposta || resposta.status >= 400) return false

  try {
    const caminho = new URL(resposta.url).pathname.toLowerCase()
    if (/login|signin|setup|entrar|acesso/.test(caminho)) return false
  } catch {
    return false
  }

  return !/type\s*=\s*["']?password/i.test(resposta.body)
}

/**
 * Depois do crawl (que pode ter seguido logout.php) ou de espera longa,
 * confirma a sessão e, se caiu, refaz o login antes das próximas etapas.
 */
export async function renovarSessao(ctx: Contexto): Promise<void> {
  if (!ctx.cookie || ctx.egress !== "direct") return
  if (await sessaoAtiva(ctx)) return

  await emitirEvento(ctx.scanId, {
    type: "step.warn",
    step: "login",
    message: "Sessão encerrada após o crawl (logout/expiração). Refazendo login.",
    severity: "warn",
  })
  ctx.cookie = null
  ctx.cookieHost = null
  // Renovação não passa pelo agente: determinístico gasta 1 tentativa e não
  // consome o teto do scan com 5 POSTs de uma sessão que já caiu.
  ctx.forcarLoginDeterministico = true
  await etapaLogin(ctx)
  ctx.forcarLoginDeterministico = false
}

export async function etapaLogin(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)

  if (!ctx.scan.authorizationConfirmed) {
    await registrarCoverage(scanId, "login", "skipped", "Autorização não confirmada.")
    return
  }

  if (ctx.egress !== "direct") {
    await registrarCoverage(
      scanId,
      "login",
      "skipped",
      "egress não direct: o fetch do login não passa por SOCKS"
    )
    return
  }

  await emitirEvento(scanId, {
    type: "step.started",
    step: "login",
    message: "Procurando formulário de login para tentativa de conta de teste…",
  })

  const credenciais: Array<[string, string]> = []
  const usuarioInformado = ctx.scan.loginUser?.trim()
  const senhaInformada = ctx.scan.loginPass?.trim()
  if (usuarioInformado && senhaInformada) {
    credenciais.push([usuarioInformado, senhaInformada])
  }
  for (const par of PARES_PADRAO) {
    if (credenciais.length >= MAX_TENTATIVAS) break
    credenciais.push(par)
  }

  const lista = paginasCandidatas(ctx)
  const contador = { tentativas: 0 }

  // 1) Determinístico primeiro: o par informado gasta 1 POST e é o caminho
  //    mais confiável (token/CSRF já tratados no parser).
  const parInformado: Array<[string, string]> =
    usuarioInformado && senhaInformada ? [[usuarioInformado, senhaInformada]] : []

  if (parInformado.length > 0) {
    if (await tentarEmPaginas(ctx, lista, parInformado, contador)) return
  }

  // 2) Agente: assume os pares restantes (form exótico, campos/etapas extras).
  //    Nunca repete o par já tentado e respeita o teto global.
  const restantes = credenciais.slice(parInformado.length)
  if (
    iaDisponivel() &&
    !ctx.forcarLoginDeterministico &&
    restantes.length > 0 &&
    contador.tentativas < MAX_TENTATIVAS
  ) {
    const agente = await loginComAgente(ctx, lista, restantes)
    if (agente?.sucesso) return
    contador.tentativas += agente?.postLogin ?? 0
  }

  // 3) Determinístico com o que sobrou (se o agente não gastou o teto).
  if (contador.tentativas < MAX_TENTATIVAS) {
    const sobra = restantes.slice(
      Math.max(0, contador.tentativas - parInformado.length)
    )
    if (await tentarEmPaginas(ctx, lista, sobra, contador)) return
  }

  await registrarCoverage(
    scanId,
    "login",
    "clean",
    `Nenhuma credencial autenticou (${contador.tentativas} tentativa(s), ${lista.length} página(s) com formulário).`
  )
  await emitirEvento(scanId, {
    type: "step.info",
    step: "login",
    message: `Sem sessão: ${contador.tentativas} tentativa(s) de credencial sem autenticação.`,
    severity: "warn",
  })
}

/** Percorre as páginas candidatas tentando um conjunto de credenciais. */
