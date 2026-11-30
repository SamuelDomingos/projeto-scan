import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage } from "../graph"
import { urlEmEscopo } from "../guard"
import { requisitar } from "../http"
import type { Contexto } from "../pipeline"
import { cabecalhosSessao, montarQuery } from "./comum"
import { extrairFormularios } from "./parse"
import type { FormularioPost, FormularioUpload } from "./tipos"

const MAX_PAGINAS = 18
const MAX_GET = 12
const MAX_POST = 6
const TIMEOUT = 8_000

/** Arquivos que não têm formulário: não vale gastar request. */
const EXTENSAO_ESTATICA =
  /\.(css|js|mjs|map|png|jpe?g|gif|svg|ico|bmp|webp|woff2?|ttf|eot|txt|xml|json|pdf|zip|gz|tar|mp4|webm)$/i

/** Páginas com mais chance de conter formulário entram primeiro. */
const PAGINA_PROMISSORA =
  /vulnerab|upload|admin|panel|search|api|form|comment|user|login|exec|sqli|xss|include|redirect|profile|account/i

/**
 * Lê páginas já crawleadas, registra os alvos de formulário no contexto e
 * devolve cobertura/evento. Roda antes do DAST.
 */
export async function etapaFormularios(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (ctx.egress !== "direct") {
    await registrarCoverage(
      scanId,
      "forms",
      "skipped",
      "egress não direct: o fetch de formulários não passa por SOCKS"
    )
    return
  }

  const paginas = [...ctx.urls]
    .filter((url) => url.startsWith("http") && !url.includes("?"))
    .filter((url) => urlEmEscopo(url, ctx))
    .filter((url) => {
      try {
        return !EXTENSAO_ESTATICA.test(new URL(url).pathname)
      } catch {
        return false
      }
    })
    .sort(
      (a, b) =>
        Number(PAGINA_PROMISSORA.test(b)) - Number(PAGINA_PROMISSORA.test(a)) ||
        a.localeCompare(b)
    )
    .slice(0, MAX_PAGINAS)

  if (paginas.length === 0) {
    await registrarCoverage(scanId, "forms", "skipped", "Nenhuma página HTML para ler formulários.")
    return
  }

  const get = new Set<string>()
  const post = new Map<string, FormularioPost>()
  const uploads = new Map<string, FormularioUpload>()

  for (const pagina of paginas) {
    if (get.size >= MAX_GET && post.size >= MAX_POST) break
    await checarCancelamento(scanId)

    let resposta
    try {
      resposta = await requisitar(pagina, {
        timeoutMs: TIMEOUT,
        maxBytes: 200_000,
        // Sessão do login automático: sem isso a página cai no /login.
        headers: cabecalhosSessao(ctx, pagina),
        seguirRedirect: true,
      })
    } catch {
      continue
    }
    if (!resposta || resposta.status >= 400) continue

    for (const form of extrairFormularios(resposta.body, resposta.url)) {
      // Form de login/senha pertence à etapaLogin (teto de credenciais).
      if (form.temSenha) continue
      if (!urlEmEscopo(form.action, ctx)) continue

      if (form.temArquivo) {
        const arquivo = form.arquivo
        if (!arquivo || form.metodo !== "post") continue
        const data = montarQuery(form.campos)
        const chave = `${form.action}|${arquivo}`
        if (uploads.size < 3 && !uploads.has(chave)) {
          uploads.set(chave, {
            pagina: form.pagina,
            action: form.action,
            data,
            arquivo,
            campos: form.campos.map((campo) => campo.nome),
          })
        }
        continue
      }

      if (form.metodo === "get") {
        const query = montarQuery(form.campos)
        if (!query) continue
        const separador = form.action.includes("?") ? "&" : "?"
        const url = `${form.action}${separador}${query}`
        if (get.size < MAX_GET) get.add(url)
        continue
      }

      const data = montarQuery(form.campos)
      if (!data) continue
      const chave = `${form.action}|${data}`
      if (post.size < MAX_POST && !post.has(chave)) {
        post.set(chave, {
          pagina: form.pagina,
          action: form.action,
          data,
          campos: form.campos.map((campo) => campo.nome),
        })
      }
    }
  }

  for (const url of get) {
    ctx.urls.add(url)
    ctx.urlsComParametros.add(url)
  }
  ctx.formulariosPost = [...post.values()]
  ctx.formulariosUpload = [...uploads.values()]

  await registrarCoverage(
    scanId,
    "forms",
    get.size + post.size + uploads.size > 0 ? "tested" : "clean",
    `${paginas.length} página(s): ${get.size} form(s) GET viraram URL com parâmetro; ${post.size} form(s) POST viraram alvo com --data; ${uploads.size} form(s) com upload.`
  )

  await emitirEvento(scanId, {
    type: get.size + post.size + uploads.size > 0 ? "step.completed" : "step.info",
    step: "forms",
    message: `Formulários: ${get.size} GET, ${post.size} POST e ${uploads.size} upload incorporados como alvo.`,
    metadata: {
      get: [...get].slice(0, 10),
      post: [...post.values()].slice(0, 6).map((item) => item.action),
      upload: [...uploads.values()].slice(0, 4).map((item) => item.action),
    },
  })
}
