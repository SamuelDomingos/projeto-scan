import type { ScanRow } from "../db"
import type { FormularioPost, FormularioUpload } from "../forms"
import type { MemoriaAlvo } from "../ai/memoria"

export const SEVERIDADES = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"] as const
export type Severidade = (typeof SEVERIDADES)[number]

export type HttpxResultado = {
  url?: string
  input?: string
  host?: string
  port?: number
  status_code?: number
  title?: string
  tech?: string[]
  webserver?: string
}

export type Porta = {
  host: string
  porta: number
  servico: string
  produto?: string
}

/** Alvo do DAST: URL e, quando vier de formulário POST, o corpo urlencoded. */
export type AlvoDast = { url: string; data?: string }

export type Contexto = {
  scan: ScanRow
  scanId: string
  alvo: string
  diretorio: string
  /** `both` (recon + DAST) ou `active` (só DAST). */
  scanType: string
  /** Alias de saída; `direct` significa sem proxy. */
  egress: string
  /** URL do proxy resolvido; null quando `egress` é `direct`. */
  proxyUrl: string | null
  stats: Record<string, number>
  /** Hosts conhecidos (domínio, subdomínio ou IP). */
  hosts: Set<string>
  /** Hosts que responderam HTTP(S). */
  vivos: Set<string>
  /** URLs completas descobertas. */
  urls: Set<string>
  /** URLs com query string utilizável por DAST. */
  urlsComParametros: Set<string>
  portas: Porta[]
  tecnologias: Set<string>
  /** Sessão autenticada pelo login automático (etapaLogin). */
  cookie: string | null
  cookieHost: string | null
  /** Prioridade do planejador IA para os alvos DAST (ordem de ataque). */
  urlDast: string[]
  /** Hosts que a IA mandou ignorar nesta rodada. */
  hostsIgnorados: Set<string>
  /** Teto de alvos DAST desta rodada (orçamento do planejador). */
  maxAlvosDast: number
  /** Hipóteses da IA e os sinais que confirmariam cada uma. */
  sinaisHipotese: { id: string; signal: string }[]
  /** Contador de chamadas de triagem IA (teto por scan). */
  triagens: number
  /** Formulários POST descobertos (alvo com --data no DAST). */
  formulariosPost: FormularioPost[]
  /** Renovação de sessão usa o login determinístico (1 tentativa, confiável). */
  forcarLoginDeterministico: boolean
  /** Re-login inteligente em 401: injetado pelo pipeline. */
  relogin?: () => Promise<void>
  /** Sessão da segunda conta de teste (comparação de autorização/IDOR). */
  cookie2: string | null
  cookie2Host: string | null
  /** Formulários com upload detectados (teste de upload seguro). */
  formulariosUpload: FormularioUpload[]
  /** Memória dos scans anteriores do mesmo alvo (null = primeiro scan). */
  memoriaAlvo: MemoriaAlvo | null
  /** Projetos Supabase e chaves públicas achados em bundle (auditoria RLS). */
  supabaseAlvos: { url: string; chave: string }[]
  /** Nomes de tabela citados no bundle (`from("...")`, `/rest/v1/...`). */
  supabaseTabelas: string[]
  /** Achados já gravados neste scan (impressão digital anti-duplicata). */
  fingerprints: Set<string>
  /** Arquivos candidatos a conteúdo pago (pdf/zip/epub/vídeo) vistos no bundle. */
  arquivosPagos: string[]
  /** Endpoints de checkout/pagamento descobertos no bundle. */
  endpointsPagamento: string[]
  /** WAF/CDN detectado (wafw00f) por host; orienta ritmo e payload. */
  waf?: Map<string, string>
}

/** Limites de volume: mantêm a varredura dentro de orçamento e rate baixo. */
export const MAX_HOSTS = 50
export const MAX_URLS_NUCLEI = 100
export const MAX_ALVOS_FFUF = 3
export const MAX_ALVOS_DAST = 4
export const MAX_ALVOS_POST = 3
export const MAX_ALVOS_WHATWEB = 10

export const PORTAS_SENSIVEIS: Record<number, { severidade: Severidade; motivo: string }> = {
  21: { severidade: "MEDIUM", motivo: "FTP exposto (texto claro)" },
  23: { severidade: "HIGH", motivo: "Telnet exposto (texto claro)" },
  3306: { severidade: "HIGH", motivo: "MySQL exposto na rede" },
  3389: { severidade: "HIGH", motivo: "RDP exposto na rede" },
  5432: { severidade: "HIGH", motivo: "PostgreSQL exposto na rede" },
  6379: { severidade: "CRITICAL", motivo: "Redis exposto sem camada de rede" },
  9200: { severidade: "HIGH", motivo: "Elasticsearch exposto" },
  27017: { severidade: "CRITICAL", motivo: "MongoDB exposto na rede" },
}

/** Rotas típicas de API/spec/painel de dev: complementa a lista base no feroxbuster. */
export const PALAVRAS_API = [
  "api/v2", "api/v3", "api/swagger.json", "api/openapi.json", "api/health", "api/status",
  "api/users", "api/user", "api/me", "api/admin", "api/config", "api/debug", "api/internal",
  "v1", "v2", "v3", "v1/users", "v1/docs", "v2/docs", "v3/api-docs", "v2/api-docs",
  "swagger/v1/swagger.json", "swagger-resources", "openapi.yaml", "openapi.yml", "redoc",
  "graphiql", "playground", "graphql/schema", "rest", "rest/v1", "rpc", "jsonrpc",
  "actuator/heapdump", "actuator/mappings", "actuator/beans", "actuator/configprops",
  ".well-known/openid-configuration", ".well-known/jwks.json", "oauth/token", "auth/login",
  "users", "accounts", "internal", "private", "staging", "test", "tmp", "old", "dev",
  "_next/static", "_profiler", "telescope", "horizon", "debug/pprof", "trace", "env",
]

/** Wordlist pequena e fixa: nada de brute force, só caminhos comuns de exposição. */
export const PALAVRAS_DISCOVERY = [
  ".git/HEAD",
  ".git/config",
  ".svn/entries",
  ".env",
  ".env.local",
  ".env.production",
  ".htaccess",
  ".htpasswd",
  ".DS_Store",
  ".aws/credentials",
  ".ssh/id_rsa",
  ".well-known/security.txt",
  "admin",
  "administrator",
  "api",
  "api/v1",
  "api/docs",
  "api-docs",
  "actuator",
  "actuator/health",
  "actuator/env",
  "backup",
  "backup.zip",
  "backup.tar.gz",
  "composer.lock",
  "config",
  "config.json",
  "console",
  "dashboard",
  "db.sql",
  "debug",
  "docker-compose.yml",
  "Dockerfile",
  "docs",
  "dump.sql",
  "graphql",
  "health",
  "info",
  "login",
  "metrics",
  "openapi.json",
  "package.json",
  "phpinfo.php",
  "robots.txt",
  "server-status",
  "server-status?auto",
  "sitemap.xml",
  "swagger",
  "swagger.json",
  "swagger-ui",
  "swagger-ui.html",
  "test",
  "uploads",
  "wp-admin",
  "wp-login.php",
]

export const MAPA_TAGS_NUCLEI: Array<{ termo: string; tag: string }> = [
  { termo: "wordpress", tag: "wp" },
  { termo: "apache", tag: "apache" },
  { termo: "nginx", tag: "nginx" },
  { termo: "php", tag: "php" },
  { termo: "node", tag: "node" },
  { termo: "java", tag: "java" },
]

/** Categorias base sempre incluídas: CVE, exposição, misconfig, painel. */
export const TAGS_NUCLEI_PADRAO = ["cve", "exposure", "misconfig", "default-logins", "panel"]
/** Passada rápida: não inclui cve (milhares de templates) para não perder o lote. */
export const TAGS_NUCLEI_RAPIDAS = ["exposure", "misconfig", "default-logins", "panel", "config"]

/** Tags extras somente em intensidade aggressive (templates que enviam payload). */
export const TAGS_NUCLEI_ATIVAS = [
  "xss",
  "sqli",
  "ssrf",
  "lfi",
  "xxe",
  "redirect",
  "cors",
  "jwt",
  "rce",
]

/** Fluxo completo de um scan. Erros viram evento + status FAILED. */
