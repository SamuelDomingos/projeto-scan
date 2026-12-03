import { parseRedisUrl } from "./redis-url"

function lista(valor: string | undefined): string[] {
  return (valor ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
}

/**
 * Proxies de saída por alias. Formato:
 *   SCAN_PROXIES=nome=socks5://host:porta,nome2=http://usuario:senha@host:porta
 * O alias "direct" nunca entra no mapa: significa saída direta.
 */
function mapaDeProxies(valor: string | undefined): Record<string, string> {
  const mapa: Record<string, string> = {}

  for (const entrada of (valor ?? "").split(",")) {
    const item = entrada.trim()
    if (!item) continue

    const separador = item.indexOf("=")
    if (separador <= 0) continue

    const nome = item.slice(0, separador).trim().toLowerCase()
    const url = item.slice(separador + 1).trim()
    if (!nome || nome === "direct" || !url) continue

    try {
      const parsed = new URL(url)
      const protocolo = parsed.protocol.replace(":", "").toLowerCase()
      if (!["http", "https", "socks4", "socks5"].includes(protocolo)) continue
      mapa[nome] = url
    } catch {
      // Entrada inválida: ignora e mantém o restante da lista.
    }
  }

  return mapa
}

export const proxies = mapaDeProxies(process.env.SCAN_PROXIES)

export const config = {
  databaseUrl: process.env.DATABASE_URL ?? "",
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",

  /**
   * `lab` (default) só aceita alvos da allowlist ou privados liberados.
   * `real` aceita alvos públicos. A autorização escrita é checada no backend
   * e gravada no registro do scan; o worker confirma de novo antes de rodar.
   */
  scanMode: process.env.SCAN_MODE === "real" ? ("real" as const) : ("lab" as const),

  allowPrivate: process.env.SCAN_ALLOW_PRIVATE === "true",
  allowlist: lista(process.env.SCAN_LAB_ALLOWLIST),

  proxies,

  /** Token opcional para GitHub API (code search exige autenticação). */
  githubToken: process.env.GITHUB_TOKEN ?? "",
  /** crt.sh ligado por padrão; CRT_SH=false desliga a consulta externa. */
  crtSh: process.env.CRT_SH !== "false",
  /** Token da API do WPScan (base de vulnerabilidades); sem ele só detecta versões. */
  wpscanToken: process.env.WPSCAN_API_TOKEN ?? "",
  /** URLs históricas (gau: Wayback/CommonCrawl/OTX); URLS_HISTORICAS=false desliga. */
  urlsHistoricas: process.env.URLS_HISTORICAS !== "false",

  toolTimeoutMs: Number(process.env.SCAN_TOOL_TIMEOUT_MS ?? 300_000),
  maxConcurrent: Number(process.env.SCAN_MAX_CONCURRENT ?? 2),

  /**
   * Endpoint OpenAI-compatível opcional (planejador, triagem, cadeias).
   * Sem chave/base o worker roda igual: toda chamada falha aberto.
   */
  ai: {
    baseUrl: (process.env.AI_BASE_URL ?? "").replace(/\/+$/, ""),
    apiKey: process.env.AI_API_KEY ?? "",
    model: process.env.AI_MODEL ?? "gemini-3.5-flash-lite",
    timeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 45_000),
    /**
     * Triagem só descarta achado quando isto é `true`. Padrão: a IA avalia e
     * explica, mas NÃO remove resultado — dois scans do mesmo alvo precisam
     * mostrar o mesmo conjunto (senão o produto parece aleatório).
     */
    triagemDescarta: process.env.AI_TRIAGE_DISCARD === "true",
  },
}

/** Alias "direct" ou ausente devolve null; quem chama decide se é erro. */
export function resolverProxy(alias: string): string | null {
  const nome = (alias ?? "").trim().toLowerCase()
  if (!nome || nome === "direct") return null
  return proxies[nome] ?? null
}

export function nomesProxies(): string[] {
  return Object.keys(proxies)
}

export const redis = parseRedisUrl(config.redisUrl)
