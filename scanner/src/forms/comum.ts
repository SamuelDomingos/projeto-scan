import type { Contexto } from "../pipeline"
import type { Campo } from "./tipos"

export function atributosDaTag(tag: string): Record<string, string> {
  const atributos: Record<string, string> = {}
  const padrao = /([a-zA-Z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g
  let resultado: RegExpExecArray | null
  while ((resultado = padrao.exec(tag))) {
    atributos[resultado[1].toLowerCase()] =
      resultado[2] ?? resultado[3] ?? resultado[4] ?? ""
  }
  return atributos
}

/** Valor plausível para uma entrada que veio vazia (só para descobrir a URL). */
function valorPadrao(nome: string, tipo: string, valor: string): string {
  if (valor) return valor
  const n = nome.toLowerCase()

  if (tipo === "submit") return ""
  if (n === "ip" || n.endsWith("ip") || n.includes("address")) return "127.0.0.1"
  if (n === "id" || n.endsWith("id") || n.includes("ident")) return "1"
  if (/page|file|doc|path|include|template/.test(n)) return "index"
  if (/email|mail/.test(n)) return "test@example.com"
  if (/cmd|command|exec|ping|host/.test(n)) return "id"
  if (/url|link|site|redirect|return|next|dest/.test(n)) return "http://example.com"
  if (/num|qty|count|limit|offset|age|year/.test(n)) return "1"
  if (/name|user|login|search|query|q|term|title|comment|message|text/.test(n)) {
    return "test"
  }
  return "1"
}

/** Cookie da sessão, só quando pertence ao host da página. */
export function cabecalhosSessao(ctx: Contexto, pagina: string): Record<string, string> {
  if (!ctx.cookie || !ctx.cookieHost) return {}
  try {
    const host = new URL(pagina).hostname.toLowerCase()
    if (host === ctx.cookieHost || host.endsWith(`.${ctx.cookieHost}`)) {
      return { cookie: ctx.cookie }
    }
  } catch {
    // URL inválida: segue sem cookie.
  }
  return {}
}

export function montarQuery(campos: Campo[]): string {
  const params = new URLSearchParams()
  for (const campo of campos) {
    const valor = valorPadrao(campo.nome, campo.tipo, campo.valor)
    params.set(campo.nome, valor)
  }
  return params.toString()
}
