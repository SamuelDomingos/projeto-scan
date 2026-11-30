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

import {
  ROTAS_LOGIN,
  MAX_CANDIDATAS,
  MAX_TENTATIVAS,
  TIMEOUT,
} from "./constantes"
import {
  autenticou,
  extrairCookies,
  formularioIa,
  localizarFormulario,
  parametrosDados,
} from "./formulario"
export async function tentarLogin(
  ctx: Contexto,
  pagina: string,
  credenciais: Array<[string, string]>,
  contador: { tentativas: number }
): Promise<boolean> {
  const { scanId } = ctx

  // GET inicial: sessão + tokens ocultos (CSRF) da página do form.
  const primeira = await requisitar(pagina, { timeoutMs: TIMEOUT })
  if (!primeira || primeira.status >= 400 || !urlEmEscopo(primeira.url, ctx)) {
    return false
  }

  let form = localizarFormulario(primeira.body, primeira.url)

  if (!form) {
    form = await formularioIa(primeira.body, primeira.url)
    if (!form) return false
  }

  if (!urlEmEscopo(form.action, ctx)) return false

  let cookies = extrairCookies(primeira.setCookie)

  for (const [usuario, senha] of credenciais) {
    if (contador.tentativas >= MAX_TENTATIVAS) break
    await checarCancelamento(scanId)
    contador.tentativas += 1

    // Re-GET antes de cada tentativa: token CSRF/sessão podem rotacionar.
    let sessao = primeira
    if (contador.tentativas > 1) {
      const atual = await requisitar(pagina, { timeoutMs: TIMEOUT })
      if (atual && atual.status < 400) {
        sessao = atual
        const reparse = localizarFormulario(atual.body, atual.url)
        if (reparse) form = reparse
        cookies = [...cookies, ...extrairCookies(atual.setCookie)]
      }
    }

    const dados = parametrosDados(form, usuario, senha)
    const alvoPost =
      form.method === "get"
        ? (() => {
            const url = new URL(form.action)
            dados.forEach((valor, chave) => url.searchParams.set(chave, valor))
            return url.toString()
          })()
        : form.action

    const resposta = await requisitar(alvoPost, {
      method: form.method === "get" ? "GET" : "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        referer: sessao.url,
        ...(cookies.length > 0 ? { cookie: [...new Set(cookies)].join("; ") } : {}),
      },
      body: form.method === "get" ? undefined : dados.toString(),
      seguirRedirect: false,
      timeoutMs: TIMEOUT,
    })

    if (!resposta) continue

    const novosCookies = [...extrairCookies(resposta.setCookie)]
    const todos = [...new Set([...cookies, ...novosCookies])]

    if (!autenticou(resposta)) {
      await registrarObservacao(
        scanId,
        null,
        "login",
        `Tentativa de login (usuário "${usuario}") não autenticou em ${form.action}. HTTP ${resposta.status}.`,
        { action: form.action, usuario, status: resposta.status }
      )
      continue
    }

    // Sucesso: grava a sessão para as ferramentas seguintes.
    ctx.cookie = todos.join("; ")
    ctx.cookieHost = new URL(form.action).hostname.toLowerCase()
    await writeFile(
      join(ctx.diretorio, "cookie-headers.txt"),
      `Cookie: ${ctx.cookie}\n`,
      "utf8"
    )

    const agora = new Date().toISOString()
    const passos = montarReproducao([
      `Abra ${form.action} no navegador (alvo autorizado).`,
      `Envie POST com os campos ${form.usuario}=<usuário de teste> e ${form.senha}=<senha de teste>.`,
      `A resposta ${resposta.status} sem marcadores de falha e com cookie novo confirma a autenticação.`,
      "Reproduza apenas em conta de teste criada para esta auditoria.",
    ])

    await registrarCoverage(
      scanId,
      "login",
      "tested",
      `Autenticou como "${usuario}" em ${ctx.cookieHost} após ${contador.tentativas} tentativa(s).`
    )
    const evidenceId = await registrarEvidence(
      scanId,
      "HTTP",
      [
        `POST ${form.action}`,
        `HTTP ${resposta.status}`,
        `usuário="${usuario}" senha=[oculta]`,
        `cookies: ${ctx.cookie.split("; ").map((c) => c.split("=")[0]).join("; ")}`,
        "",
        resposta.body.slice(0, 1_000),
      ].join("\n")
    )
    await registrarObservacao(
      scanId,
      null,
      "login",
      `Sessão autenticada como "${usuario}" em ${ctx.cookieHost}; cookie propagado às ferramentas.`,
      { host: ctx.cookieHost, usuario, at: agora, evidenceId }
    )

    await emitirEvento(scanId, {
      type: "step.completed",
      step: "login",
      message: `Login automático ok em ${ctx.cookieHost} como "${usuario}" (${agora}). Sessão vale para crawl, nuclei e DAST.`,
      metadata: { host: ctx.cookieHost, usuario, tentativas: contador.tentativas },
    })

    // Reprodução fica registrada junto da observação de login.
    await registrarObservacao(scanId, null, "login", passos, { kind: "reproduction" })
    return true
  }

  return false
}

export function paginasCandidatas(ctx: Contexto): string[] {
  const ESTATICO =
    /\.(css|js|mjs|map|png|jpe?g|gif|svg|ico|bmp|webp|woff2?|ttf|eot|xml|json|txt|pdf)$/i
  const PRIORIDADE_LOGIN =
    /login|signin|auth|session|entrar|acesso|conta|admin|painel/i

  const candidatas = new Set<string>()
  const paginas = [...ctx.urls]
    .filter((url) => url.startsWith("http") && !url.includes("?"))
    .filter((url) => {
      try {
        return !ESTATICO.test(new URL(url).pathname)
      } catch {
        return false
      }
    })
    .sort(
      (a, b) =>
        Number(PRIORIDADE_LOGIN.test(b)) - Number(PRIORIDADE_LOGIN.test(a)) ||
        a.localeCompare(b)
    )

  for (const url of paginas) {
    candidatas.add(url)
    if (candidatas.size >= MAX_CANDIDATAS) break
  }

  if (candidatas.size < MAX_CANDIDATAS) {
    for (const host of [...ctx.vivos].slice(0, 3)) {
      for (const esquema of ["http", "https"]) {
        for (const rota of ROTAS_LOGIN) {
          const url = `${esquema}://${host}${rota}`
          if (urlEmEscopo(url, ctx)) candidatas.add(url)
          if (candidatas.size >= MAX_CANDIDATAS) break
        }
        if (candidatas.size >= MAX_CANDIDATAS) break
      }
      if (candidatas.size >= MAX_CANDIDATAS) break
    }
  }

  return [...candidatas].filter((url) => urlEmEscopo(url, ctx))
}

/**
 * Abre uma sessão com a SEGUNDA conta de teste (menor privilégio). Uma
 * tentativa por par informado, sem padrões: é conta de laboratório fornecida
 * pelo dono do scan. Devolve cookie e host, sem tocar na sessão principal.
 */
export async function iniciarSessaoSecundaria(
  ctx: Contexto
): Promise<{ cookie: string; host: string } | null> {
  const usuario = ctx.scan.loginUser2?.trim()
  const senha = ctx.scan.loginPass2?.trim()
  if (!usuario || !senha) return null
  if (ctx.egress !== "direct") return null
  if (!ctx.scan.authorizationConfirmed) return null

  for (const pagina of paginasCandidatas(ctx)) {
    await checarCancelamento(ctx.scanId)

    const primeira = await requisitar(pagina, { timeoutMs: TIMEOUT })
    if (!primeira || primeira.status >= 400) continue

    const formulario =
      localizarFormulario(primeira.body, primeira.url) ??
      (await formularioIa(primeira.body, primeira.url))
    if (!formulario || !urlEmEscopo(formulario.action, ctx)) continue

    const cookies = extrairCookies(primeira.setCookie)
    const resposta = await requisitar(formulario.action, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        referer: primeira.url,
        ...(cookies.length > 0 ? { cookie: cookies.join("; ") } : {}),
      },
      body: parametrosDados(formulario, usuario, senha).toString(),
      seguirRedirect: false,
      timeoutMs: TIMEOUT,
    })
    if (!resposta) continue

    const todos = [...new Set([...cookies, ...extrairCookies(resposta.setCookie)])]
    if (!autenticou(resposta)) continue

    return {
      cookie: todos.join("; "),
      host: new URL(formulario.action).hostname.toLowerCase(),
    }
  }

  return null
}

export async function tentarEmPaginas(
  ctx: Contexto,
  paginas: string[],
  credenciais: Array<[string, string]>,
  contador: { tentativas: number }
): Promise<boolean> {
  for (const pagina of paginas) {
    await checarCancelamento(ctx.scanId)
    if (contador.tentativas >= MAX_TENTATIVAS) break

    try {
      if (await tentarLogin(ctx, pagina, credenciais, contador)) return true
    } catch {
      // Página hostil/form quebrado: tenta a próxima candidata.
      continue
    }
  }
  return false
}
