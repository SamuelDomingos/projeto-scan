/**
 * Identidade e URLs públicas do site, usadas por metadata, robots, sitemap,
 * manifest e JSON-LD. `NEXT_PUBLIC_SITE_URL` é a única fonte do domínio.
 */
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "")

if (process.env.NODE_ENV === "production" && !siteUrl) {
  throw new Error(
    "NEXT_PUBLIC_SITE_URL é obrigatório no build de produção (ex.: https://app.seudominio.com).",
  )
}

const siteUrlFinal = siteUrl ?? "http://localhost:3000"

export const SITE_URL = /^https?:\/\//.test(siteUrlFinal)
  ? siteUrlFinal
  : `https://${siteUrlFinal}`

export const SITE_NAME = "Project Scan"

export const SITE_TITLE = "Project Scan — varredura de segurança com ferramentas reais"

export const SITE_DESCRIPTION =
  "Descubra a superfície de ataque dos seus domínios com reconhecimento, portas, serviços e vulnerabilidades conhecidas. Acompanhe cada etapa em tempo real."

export const SITE_KEYWORDS = [
  "Project Scan",
  "scan de segurança",
  "varredura de vulnerabilidades",
  "reconhecimento de subdomínios",
  "nmap",
  "nuclei",
  "segurança ofensiva",
]

/**
 * Imagem OG gerada por `app/opengraph-image.tsx`. O rewrite em
 * `next.config.ts` publica a mesma imagem em `/opengraph-image.png` para que
 * crawlers não caiam no redirect de sessão do proxy (que ignora caminhos com
 * extensão).
 */
export const SITE_OG_IMAGE = "/opengraph-image.png"

/** Rotas da área logada: não devem ser indexadas nem rastreadas. */
export const PRIVATE_ROUTES = [
  "/novo-scan",
  "/meus-scans",
  "/dominios",
  "/metricas",
  "/minha-conta",
]

/** Links compartilhados com token — não indexar. */
export const UNLISTED_ROUTES: string[] = []

/** Rotas públicas indexáveis do site. */
export const PUBLIC_ROUTES = [] as const

export function absoluteUrl(path = "/"): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`
}
