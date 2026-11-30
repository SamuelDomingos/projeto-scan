/**
 * Lê `SCAN_PROXIES` (`nome=url,nome2=url2`) como mapa nome → URL.
 * Nomes são normalizados para minúsculas (viram aliases públicos da API).
 */
function parseProxies(valor: string | undefined): Record<string, string> {
  const mapa: Record<string, string> = {}

  for (const item of (valor ?? "").split(",")) {
    const separador = item.indexOf("=")
    if (separador <= 0) continue

    const nome = item.slice(0, separador).trim().toLowerCase()
    const url = item.slice(separador + 1).trim()
    if (nome && url) mapa[nome] = url
  }

  return mapa
}

/**
 * Acesso tipado e centralizado às variáveis de ambiente.
 */
export default () => ({
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: parseInt(process.env.PORT ?? "3333", 10),

  databaseUrl: process.env.DATABASE_URL,
  redisUrl: process.env.REDIS_URL,

  frontendUrl: process.env.FRONTEND_URL,
  corsOrigins: (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origem) => origem.trim())
    .filter(Boolean),

  auth: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    accessTtl: process.env.ACCESS_TOKEN_TTL ?? "15m",
    refreshTtlDays: parseInt(process.env.REFRESH_TOKEN_TTL_DAYS ?? "30", 10),
    cookieDomain: process.env.COOKIE_DOMAIN || undefined,
    cookieSecure: process.env.COOKIE_SECURE === "true",
    csrfEnabled: process.env.CSRF_ENABLED === "true",
    throttleTtl: parseInt(process.env.AUTH_THROTTLE_TTL ?? "60", 10),
    throttleLimit: parseInt(process.env.AUTH_THROTTLE_LIMIT ?? "10", 10),
  },

  encryptionKey: process.env.SECRETS_ENCRYPTION_KEY,

  /**
   * Verificação de vazamentos de credenciais (HIBP). Sem `HIBP_API_KEY` a
   * rota responde 503.
   */
  leaks: {
    hibpApiKey: (process.env.HIBP_API_KEY ?? "").trim(),
  },

  /**
   * Análise assistida (resumo executivo + prompt de correção por achado).
   * Qualquer endpoint compatível com OpenAI: OpenAI, OpenRouter, Ollama,
   * LM Studio… Sem `AI_BASE_URL` a análise fica desligada.
   */
  ai: {
    baseUrl: (process.env.AI_BASE_URL ?? "").trim().replace(/\/+$/, ""),
    apiKey: process.env.AI_API_KEY ?? "",
    model: process.env.AI_MODEL ?? "gpt-4o-mini",
    timeoutMs: parseInt(process.env.AI_TIMEOUT_MS ?? "60000", 10),
  },

  scan: {
    /**
     * `lab` (default) só permite alvos em allowlist/privados de laboratório;
     * `real` libera alvos públicos. Nenhuma moda autoriza scan sem a
     * confirmação de autorização gravada no Scan/Domain.
     */
    mode: process.env.SCAN_MODE === "real" ? "real" : "lab",
    allowPrivate: process.env.SCAN_ALLOW_PRIVATE === "true",
    allowlist: (process.env.SCAN_LAB_ALLOWLIST ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
    maxConcurrent: parseInt(process.env.SCAN_MAX_CONCURRENT ?? "2", 10),
    toolTimeoutMs: parseInt(process.env.SCAN_TOOL_TIMEOUT_MS ?? "300000", 10),
    proxies: parseProxies(process.env.SCAN_PROXIES),
  },
})
