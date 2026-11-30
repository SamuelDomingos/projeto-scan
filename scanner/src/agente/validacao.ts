import { urlEmEscopo } from "../guard"
import type { OpcoesHttp } from "../http"
import { FERRAMENTAS_PERMITIDAS, type Ferramenta } from "../runner"
import type { Contexto } from "../pipeline"
import {
  type AcaoFerramenta,
  type AcaoHttp,
  type EstadoAgente,
  texto,
  cookieJar,
} from "./tipos"

const TIMEOUT_HTTP = 8_000
const CORPO_MAX = 8_000

const CABECALHOS_PERMITIDOS = new Set([
  "accept",
  "content-type",
  "referer",
  "origin",
  "x-requested-with",
  "user-agent",
  "accept-language",
])

const FERRAMENTAS_COM_HEADER = new Set<string>(["httpx", "nuclei", "ffuf", "katana"])

const FLAGS_PROIBIDAS = [
  "--os-shell",
  "--os-pwn",
  "--file-write",
  "--file-dest",
  "--sql-shell",
  "--dump-all",
  "--passwords",
  "--priv-esc",
]

export type Severidade = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO"

/** Anti-loop de ferramentas. */
export const FERRAMENTAS_EXECUTADAS = new Set<string>()

export function validarSeveridade(valor: string): Severidade | null {
  const v = valor.toUpperCase()
  if (/^(CRITICAL|HIGH|MEDIUM|LOW|INFO)$/.test(v)) return v as Severidade
  return null
}

export function validarHttp(
  ctx: Contexto,
  acao: AcaoHttp,
  estado: EstadoAgente
): { erro: string } | { requisicao: OpcoesHttp; url: string; contaLogin: boolean } {
  const metodo = (acao.metodo ?? "GET").toUpperCase()
  if (metodo !== "GET" && metodo !== "POST") {
    return { erro: `Método não permitido: ${metodo}. Use GET ou POST.` }
  }

  const url = texto(acao.url, 500)
  if (!url) return { erro: "URL é obrigatória na ação http." }
  if (!urlEmEscopo(url, ctx)) return { erro: "URL fora do escopo do scan." }

  const cabecalhos: Record<string, string> = {}
  if (acao.cabecalhos) {
    for (const [chave, valor] of Object.entries(acao.cabecalhos)) {
      if (!CABECALHOS_PERMITIDOS.has(chave.toLowerCase())) {
        return { erro: `Cabeçalho não permitido: ${chave}.` }
      }
      cabecalhos[chave] = texto(valor, 200)
    }
  }

  const corpo = texto(acao.corpo, CORPO_MAX)
  const contaLogin = /login|signin|entrar|acesso/i.test(url) || metodo === "POST"

  return {
    requisicao: {
      method: metodo,
      headers: cabecalhos,
      body: corpo || undefined,
      timeoutMs: TIMEOUT_HTTP,
      maxBytes: CORPO_MAX,
      seguirRedirect: acao.seguirRedirect ?? false,
    },
    url,
    contaLogin,
  }
}

/** Anti-flag destrutiva. */
export function temFlagsProibidas(args: string[]): boolean {
  const textoArgs = args.join(" ").toLowerCase()
  return FLAGS_PROIBIDAS.some((f) => textoArgs.includes(f.toLowerCase()))
}

export function assinaturaFerramenta(ferramenta: string, args: string[]): string {
  return `${ferramenta}:${args.slice(0, 6).join(" ")}`.slice(0, 200)
}

/** Ferramenta do agente roda com a mesma sessão da etapa http, mas só quando
 * todas as URLs dos args são do host que autenticou (`-H` não vaza sessão).
 * Sem URL direta nos args (ex.: `-l arquivo`), roda anônima. */
export function argsComSessao(
  ferramenta: Ferramenta,
  args: string[],
  estado: EstadoAgente
): string[] {
  const cookie = cookieJar(estado)
  const host = (estado.cookieHost ?? "").toLowerCase()
  if (!cookie || !host) return args
  if (!FERRAMENTAS_COM_HEADER.has(ferramenta)) return args

  const urls = args.filter((arg) => /^https?:\/\//i.test(arg))
  if (urls.length === 0) return args

  const todosNoHost = urls.every((url) => {
    try {
      return new URL(url).hostname.toLowerCase() === host
    } catch {
      return false
    }
  })
  if (!todosNoHost) return args
  if (args.some((arg) => arg === "-H" || arg.startsWith("-H"))) return args

  return [...args, "-H", `Cookie: ${cookie}`]
}

export function validarFerramenta(
  ctx: Contexto,
  acao: AcaoFerramenta,
  estado: EstadoAgente
): { erro: string } | { ferramenta: Ferramenta; args: string[] } {
  const ferramenta = texto(acao.ferramenta, 40) as Ferramenta
  if (!FERRAMENTAS_PERMITIDAS.includes(ferramenta)) {
    return { erro: `Ferramenta não permitida: ${ferramenta}.` }
  }

  const args: string[] = []
  if (acao.args && typeof acao.args === "object") {
    for (const [chave, valor] of Object.entries(acao.args)) {
      const chaveTexto = texto(chave, 40)
      if (!chaveTexto) continue
      args.push(chaveTexto.startsWith("-") ? chaveTexto : `-${chaveTexto}`)
      if (valor !== true && valor !== undefined && valor !== null) {
        args.push(texto(valor, 300))
      }
    }
  }

  return { ferramenta, args: argsComSessao(ferramenta, args, estado) }
}
