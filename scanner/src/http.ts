/**
 * Cliente HTTP mínimo para checagens web/OSINT. Sem dependência externa,
 * com timeout, redirect controlado, validação de destino e teto de bytes.
 * Inclui evasão ativa: rotação de User-Agent, jitter entre requisições e
 * detecção de desafio JS (Cloudflare Turnstile etc.).
 */

export type RespostaHttp = {
  url: string
  status: number
  headers: Record<string, string>
  setCookie: string[]
  body: string
  location: string | null
}

export type OpcoesHttp = {
  method?: string
  headers?: Record<string, string>
  body?: string
  timeoutMs?: number
  maxBytes?: number
  seguirRedirect?: boolean
  validarUrl?: (url: string) => boolean
  /** Se true, aplica jitter antes da requisição (evasão ativa). */
  jitter?: boolean
  /** User-Agent customizado; se omitido, usa rotação automática. */
  userAgent?: string
}

/** Classificação de bloqueio por WAF/anti-bot/rate-limit a partir da resposta. */
export type BloqueioWaf = {
  bloqueado: boolean
  tipo: "ratelimit" | "cloudflare" | "captcha" | "js_challenge" | "generic" | "none"
}

const TIMEOUT_PADRAO = 8_000
const MAX_BYTES_PADRAO = 200_000
const MAX_REDIRECTS = 5

const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
  "Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1",
]

let indiceUa = 0

/** Contador de erros consecutivos (429/WAF) para jitter adaptativo. */
let errosConsecutivos = 0

/** Próximo User-Agent da rotação (round-robin simples). */
export function proximoUserAgent(): string {
  const ua = USER_AGENTS[indiceUa % USER_AGENTS.length]
  indiceUa += 1
  return ua
}

/** Jitter adaptativo: aumenta com erros consecutivos, decai com sucesso. */
export function jitterAdaptativo(erro: boolean): number {
  if (erro) errosConsecutivos += 1
  else errosConsecutivos = Math.max(0, errosConsecutivos - 1)
  const base = 250 + Math.min(errosConsecutivos * 300, 5000)
  return Math.floor(Math.random() * (base + 1000)) + base
}

/** Reporta erro de rede/WAF para ajuste adaptativo do jitter. Chamar em 429/timeout/WAF. */
export function registrarErroHttp(): number {
  return jitterAdaptativo(true)
}

const STATUS_REDIRECT = new Set([301, 302, 303, 307, 308])

const PADROES_WAF: Array<{ tipo: BloqueioWaf["tipo"]; re: RegExp }> = [
  { tipo: "ratelimit", re: /too many requests|rate limit|throttl/i },
  { tipo: "cloudflare", re: /cloudflare|cf-ray|just a moment|attention required/i },
  { tipo: "captcha", re: /captcha|recaptcha|hcaptcha|are you (a )?human/i },
  { tipo: "js_challenge", re: /turnstile|challenge-platform|cf-chl-widget|verify you are human|enable javascript/i },
  { tipo: "generic", re: /access denied|forbidden|blocked|not allowed|security check/i },
]

function obterSetCookie(headers: Headers): string[] {
  const comMetodo = headers as Headers & { getSetCookie?: () => string[] }
  if (typeof comMetodo.getSetCookie === "function") return comMetodo.getSetCookie()

  const unico = headers.get("set-cookie")
  return unico ? [unico] : []
}

async function lerLimitado(res: Response, limite: number): Promise<string> {
  if (!res.body) return ""

  const leitor = res.body.getReader()
  const partes: Uint8Array[] = []
  let total = 0

  try {
    while (total < limite) {
      const { done, value } = await leitor.read()
      if (done) break
      if (!value) continue
      partes.push(value)
      total += value.length
    }
  } catch {
    // Timeout ou stream interrompido: devolve o que já chegou.
  } finally {
    await leitor.cancel().catch(() => undefined)
  }

  return Buffer.concat(partes.map((parte) => Buffer.from(parte)))
    .subarray(0, limite)
    .toString("utf8")
}

async function montarResposta(
  res: Response,
  urlFinal: string,
  limite: number
): Promise<RespostaHttp> {
  const headers: Record<string, string> = {}
  res.headers.forEach((valor, chave) => {
    headers[chave.toLowerCase()] = valor
  })

  const body = await lerLimitado(res, limite)

  return {
    url: urlFinal,
    status: res.status,
    headers,
    setCookie: obterSetCookie(res.headers),
    body,
    location: headers.location ?? null,
  }
}

/** Detecta bloqueio de WAF/anti-bot/rate-limit numa resposta já recebida. */
export function detectarWaf(resposta: RespostaHttp | null): BloqueioWaf {
  if (!resposta) return { bloqueado: false, tipo: "none" }
  if (resposta.status === 429) return { bloqueado: true, tipo: "ratelimit" }
  if (resposta.status === 403 || resposta.status === 503) {
    const corpus = `${resposta.body ?? ""}\n${Object.entries(resposta.headers ?? {})
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n")}`
    for (const { tipo, re } of PADROES_WAF) {
      if (re.test(corpus)) return { bloqueado: true, tipo }
    }
    if ((resposta.body ?? "").length < 400) {
      return { bloqueado: true, tipo: "generic" }
    }
  }
  return { bloqueado: false, tipo: "none" }
}

/** Detecção comportamental: mesmo status/tamanho em URLs diferentes sugere WAF estático. */
export type SinalComportamental = {
  suspeito: boolean
  motivo: string | null
}

export function analisarComportamento(
  historico: Array<{ status: number; tamanho: number; url: string }>
): SinalComportamental {
  if (historico.length < 5) return { suspeito: false, motivo: null }
  const ultimos = historico.slice(-5)
  const mesmasRespostas = ultimos.every(
    (r) => r.status === ultimos[0].status && r.tamanho === ultimos[0].tamanho
  )
  const urlsDiferentes = new Set(ultimos.map((r) => r.url)).size > 1
  if (mesmasRespostas && urlsDiferentes) {
    return {
      suspeito: true,
      motivo: "Mesmo status/tamanho em URLs diferentes: possível WAF ou página estática.",
    }
  }
  return { suspeito: false, motivo: null }
}

/** Backoff exponencial com jitter (ms), teto de 60s. */
export function backoffMs(tentativa: number, base = 400): number {
  const expo = Math.min(60_000, base * Math.pow(2, Math.max(0, tentativa - 1)))
  const jitter = Math.floor(Math.random() * Math.min(1_000, expo * 0.25))
  return expo + jitter
}

/** Devolve null em erro de rede/timeout/destino fora de escopo. Nunca lança. */
export async function requisitar(
  url: string,
  opcoes: OpcoesHttp = {}
): Promise<RespostaHttp | null> {
  if (opcoes.jitter) {
    await new Promise((resolve) => setTimeout(resolve, jitterAdaptativo(false)))
  }

  const timeoutMs = opcoes.timeoutMs ?? TIMEOUT_PADRAO
  const limite = opcoes.maxBytes ?? MAX_BYTES_PADRAO
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    let atual = url

    for (let salto = 0; salto < MAX_REDIRECTS; salto += 1) {
      if (opcoes.validarUrl && !opcoes.validarUrl(atual)) return null

      const ua = opcoes.userAgent ?? proximoUserAgent()
      const res = await fetch(atual, {
        method: opcoes.method ?? "GET",
        headers: {
          "user-agent": ua,
          accept: "*/*",
          ...(opcoes.headers ?? {}),
        },
        body: opcoes.body,
        redirect: "manual",
        signal: controller.signal,
      })

      if (opcoes.seguirRedirect && STATUS_REDIRECT.has(res.status)) {
        const location = res.headers.get("location")
        await res.body?.cancel().catch(() => undefined)
        if (!location) return null
        atual = new URL(location, atual).toString()
        continue
      }

      return await montarResposta(res, atual, limite)
    }

    return null
  } catch {
    registrarErroHttp()
    return null
  } finally {
    clearTimeout(timer)
  }
}
