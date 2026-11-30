import { lookup } from "node:dns/promises"
import net from "node:net"

const HOSTS_BLOQUEADOS = new Set([
  "localhost",
  "instance-data",
  "metadata.google.internal",
  "metadata.goog",
])

const SUFIXOS_BLOQUEADOS = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
]

const TIMEOUT_PADRAO_MS = 15_000

function ehIPv4Privada(ip: string): boolean {
  const octetos = ip.split(".").map(Number)
  if (octetos.length !== 4 || octetos.some((o) => !Number.isInteger(o))) {
    return true
  }

  const [a, b] = octetos
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 0) return true
  if (a === 192 && b === 168) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a >= 224) return true
  return false
}

function ehIPv6Privada(ip: string): boolean {
  const normal = ip.toLowerCase().split("%")[0]

  if (normal.startsWith("::ffff:")) {
    const ipv4 = normal.slice(7)
    if (net.isIPv4(ipv4)) return ehIPv4Privada(ipv4)
  }

  if (normal === "::" || normal === "::1") return true

  const primeiro = parseInt(normal.split(":")[0] || "0", 16)
  if ((primeiro & 0xfe00) === 0xfc00) return true
  if ((primeiro & 0xffc0) === 0xfe80) return true
  if ((primeiro & 0xff00) === 0xff00) return true
  return false
}

/** Um endereço que não é IP é tratado como suspeito (defesa em profundidade). */
export function enderecoBloqueado(endereco: string): boolean {
  const familia = net.isIP(endereco)
  if (familia === 4) return ehIPv4Privada(endereco)
  if (familia === 6) return ehIPv6Privada(endereco)
  return true
}

function hostBloqueado(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (HOSTS_BLOQUEADOS.has(host)) return true
  return SUFIXOS_BLOQUEADOS.some((sufixo) => host.endsWith(sufixo))
}

export type SecureFetchOptions = {
  method?: string
  headers?: Record<string, string>
  body?: string
  timeoutMs?: number
  /** Injeção para testes; por padrão usa o `fetch` global. */
  fetchImpl?: typeof fetch
}

/**
 * `fetch` com proteção SSRF: apenas http/https, sem credenciais na URL,
 * hosts e endereços privados bloqueados (também via DNS) e sem seguimento
 * de redirects (`redirect: "manual"` — quem chama decide se revalida a
 * `Location` com esta mesma função).
 */
/**
 * Valida esquema, credenciais, host e endereços resolvidos (IPv4/IPv6).
 * Exportado para reuso em webhooks e navegador headless.
 */
export async function validarUrlPublica(url: string): Promise<URL> {
  const parsed = new URL(url)

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Esquema não permitido: ${parsed.protocol}`)
  }
  if (parsed.username || parsed.password) {
    throw new Error("URL com credenciais não é permitida")
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "")

  if (hostBloqueado(hostname)) {
    throw new Error(`Host bloqueado: ${hostname}`)
  }

  if (net.isIP(hostname)) {
    if (enderecoBloqueado(hostname)) {
      throw new Error(`Endereço privado bloqueado: ${hostname}`)
    }
  } else {
    const enderecos = await lookup(hostname, { all: true, verbatim: true })
    if (!enderecos.length) {
      throw new Error(`Host não resolveu: ${hostname}`)
    }
    if (enderecos.some(({ address }) => enderecoBloqueado(address))) {
      throw new Error(`Host privado bloqueado: ${hostname}`)
    }
  }

  return parsed
}

export async function secureFetch(
  url: string,
  options: SecureFetchOptions = {},
): Promise<Response> {
  await validarUrlPublica(url)

  const fetchImpl = options.fetchImpl ?? fetch

  return fetchImpl(url, {
    method: options.method ?? "GET",
    headers: options.headers,
    body: options.body,
    redirect: "manual",
    signal: AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_PADRAO_MS),
  })
}
