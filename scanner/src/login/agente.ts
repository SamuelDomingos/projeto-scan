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

import { mascararSegredos } from "./formulario"
import { TIMEOUT } from "./constantes"
export const SISTEMA_AGENTE_LOGIN = [
  "Você é um agente de autenticação de um pentest AUTORIZADO.",
  "A cada resposta você escreve UMA ação JSON, que o executor roda e devolve a",
  "observação real (status, headers, cookie, corpo). Tipos permitidos:",
  '{"tipo":"http","metodo":"GET|POST","url":"http(s)://...","cabecalhos":{},"corpo":"a=b&c=d","seguirRedirect":false}',
  '{"tipo":"fim","sucesso":true|false,"cookie":"nome=valor; ...","motivo":"...","credencial":"usuario"}',
  "Regras duras:",
  "1. Use SOMENTE as credenciais fornecidas; nunca invente usuário/senha.",
  "2. O executor limita a 5 POSTs de login; não tente contornar.",
  "3. Fique no host do alvo; URLs fora do escopo são rejeitadas.",
  "4. Antes de cada POST, faça GET na página do formulário para renovar",
  "   token CSRF e sessão. Envie os campos hidden que encontrar.",
  "5. Em 302, verifique o header location: se voltar para login, falhou.",
  "6. Só responda fim com sucesso=true quando houver sinal real de sessão",
  "   (302 para fora de /login ou 200 sem formulário de senha e com cookie).",
  "7. Uma ação por mensagem. Somente JSON, sem texto em volta.",
].join(" ")

export async function loginComAgente(
  ctx: Contexto,
  paginas: string[],
  credenciais: Array<[string, string]>
): Promise<{ sucesso: boolean; postLogin: number } | null> {
  if (!iaDisponivel() || paginas.length === 0) return null

  const host = new URL(paginas[0]).hostname
  const confirmacao = `http://${host}/`

  const resultado = await rodarAgente(ctx, {
    sistema: SISTEMA_AGENTE_LOGIN,
    tarefa: JSON.stringify({
      alvo: host,
      paginas,
      credenciais: credenciais.map(([usuario, senha]) => ({ usuario, senha })),
      dica: "DVWA/WordPress usam token hidden; re-GET antes de cada POST.",
    }),
    maxPassos: 12,
    validarFim: async (fim, estado) => {
      if (fim.sucesso !== true) return true
      const cookie = cookieJar(estado) || String(fim.cookie ?? "").trim()
      if (!cookie.includes("=")) return false

      // Segue redirect: sem isso um 302 para /login.php passaria como "ok".
      const resposta = await requisitar(confirmacao, {
        headers: { cookie },
        seguirRedirect: true,
        timeoutMs: TIMEOUT,
      })
      if (!resposta || resposta.status >= 400) return false

      const caminho = (() => {
        try {
          return new URL(resposta.url).pathname.toLowerCase()
        } catch {
          return ""
        }
      })()
      if (/login|signin|setup|entrar|acesso/.test(caminho)) return false
      return !/type\s*=\s*["']?password/i.test(resposta.body)
    },
  })

  if (!resultado) return null

  if (!resultado.sucesso) {
    await registrarObservacao(
      ctx.scanId,
      null,
      "login",
      `Agente de login encerrou sem sessão: ${resultado.motivo || "sem motivo informado"}.`,
      { passos: resultado.passos, postLogin: resultado.postLogin }
    )
    return { sucesso: false, postLogin: resultado.postLogin }
  }

  const cookie = (resultado.cookie ?? "").trim()
  if (!cookie.includes("=")) return { sucesso: false, postLogin: resultado.postLogin }

  ctx.cookie = cookie
  ctx.cookieHost = host.toLowerCase()
  const caminhoCookie = join(ctx.diretorio, "cookie-headers.txt")
  const conteudoCookie = `Cookie: ${cookie}\n`
  await writeFile(caminhoCookie, conteudoCookie, "utf8")

  const historicoMascarado = resultado.historico
    .map((linha) => mascararSegredos(linha))
    .join("\n\n")
    .slice(0, 8_000)

  const agora = new Date().toISOString()
  const usuario = resultado.credencial || "conta de teste"

  await registrarCoverage(
    ctx.scanId,
    "login",
    "tested",
    `Agente autenticou como "${usuario}" em ${ctx.cookieHost} em ${resultado.passos} passo(s) (${resultado.postLogin} POST(s)).`
  )
  await registrarEvidence(
    ctx.scanId,
    "HTTP",
    [
      `login por agente em ${agora}`,
      `usuário="${usuario}" senha=[oculta]`,
      `cookies: ${cookie.split("; ").map((item) => item.split("=")[0]).join("; ")}`,
      `arquivo de header: ${conteudoCookie.length} bytes`,
      `ações: ${resultado.historico.length}`,
      "",
      historicoMascarado,
    ].join("\n")
  )
  await registrarObservacao(
    ctx.scanId,
    null,
    "login",
    `Sessão autenticada pelo agente como "${usuario}" em ${ctx.cookieHost}; cookie propagado às ferramentas.`,
    {
      host: ctx.cookieHost,
      usuario,
      at: agora,
      motivo: resultado.motivo,
      acoes: resultado.historico.length,
    }
  )
  await emitirEvento(ctx.scanId, {
    type: "step.completed",
    step: "login",
    message: `Agente de login ok em ${ctx.cookieHost} como "${usuario}" (${agora}). ${resultado.postLogin} tentativa(s) de POST; sessão propagada.`,
    metadata: { host: ctx.cookieHost, usuario, tentativas: resultado.postLogin },
  })

  return { sucesso: true, postLogin: resultado.postLogin }
}

