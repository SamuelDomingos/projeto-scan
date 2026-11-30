import { ApiError } from "./api-error"
import type { ApiErrorBody } from "./types"

/** Prefixo do proxy same-origin do Next (ver app/api/[...path]/route.ts). */
export const API_PREFIX = "/api"

const NO_RETRY_PATHS = new Set([
  "/v1/auth/login",
  "/v1/auth/register",
  "/v1/auth/refresh",
  "/v1/auth/logout",
])

function extractMessage(body: ApiErrorBody | null, fallback: string): string {
  if (!body) return fallback
  if (typeof body.detail === "string" && body.detail.trim()) return body.detail
  if (Array.isArray(body.message)) return body.message[0] ?? fallback
  return body.message ?? fallback
}

export type ApiRequestOptions = Omit<RequestInit, "body"> & { body?: unknown }

type ResultadoRefresh = "renovado" | "sessao-invalida" | "erro"

async function refreshSession(): Promise<ResultadoRefresh> {
  try {
    const response = await fetch(`${API_PREFIX}/v1/auth/refresh`, {
      method: "POST",
      credentials: "same-origin",
    })
    if (response.ok) return "renovado"
    // 401/403 = refresh recusado (sessão morta; o proxy já limpa os cookies).
    if (response.status === 401 || response.status === 403)
      return "sessao-invalida"
    return "erro"
  } catch {
    return "erro"
  }
}

function toApiError(response: Response, data: ApiErrorBody | null): ApiError {
  return new ApiError(
    response.status,
    extractMessage(data, "Erro inesperado"),
    data ?? undefined
  )
}

function rotaPublica(): boolean {
  if (typeof window === "undefined") return true
  const { pathname } = window.location
  return pathname === "/" || pathname === "/auth" || pathname.startsWith("/auth/")
}

/**
 * Sessão inválida (401 que não foi resolvido pelo refresh): leva ao login
 * sem exibir erro. Páginas públicas são ignoradas (o /auth e a home podem
 * chamar a API sem sessão, ex.: carregar quem é o usuário logado).
 */
function encerrarSessao(): void {
  if (rotaPublica()) return
  const url = new URL("/auth", window.location.origin)
  url.searchParams.set("redirect", window.location.pathname)
  window.location.replace(url.toString())
}

const METODOS_SEGUROS = new Set(["GET", "HEAD", "OPTIONS"])

/** Lê o cookie `csrf_token` (double-submit) para o header exigido pelo backend. */
function csrfToken(): string | null {
  if (typeof document === "undefined") return null
  const combinacao = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/)
  return combinacao ? decodeURIComponent(combinacao[1]) : null
}

async function execute<T>(
  path: string,
  options: ApiRequestOptions,
  allowRefresh: boolean
): Promise<T> {
  const { body, headers, ...init } = options
  const hasBody = body !== undefined
  const metodo = (init.method ?? "GET").toUpperCase()
  const tokenCsrf = METODOS_SEGUROS.has(metodo) ? null : csrfToken()

  const response = await fetch(`${API_PREFIX}${path}`, {
    ...init,
    headers: {
      accept: "application/json",
      ...(hasBody ? { "content-type": "application/json" } : {}),
      ...(tokenCsrf ? { "x-csrf-token": tokenCsrf } : {}),
      ...headers,
    },
    body: hasBody ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  })

  if (response.status === 401 && !NO_RETRY_PATHS.has(path)) {
    if (allowRefresh) {
      const resultado = await refreshSession()
      if (resultado === "renovado") return execute<T>(path, options, false)
      // Só leva ao login quando a recusa é definitiva; 429/5xx não derrubam
      // a sessão (o refresh pode voltar a funcionar em seguida).
      if (resultado === "sessao-invalida") encerrarSessao()
    } else {
      // Tokens recém-renovados ainda foram recusados: sessão inválida.
      encerrarSessao()
    }
  }

  const data: ApiErrorBody | T | null = await response.json().catch(() => null)

  if (!response.ok) throw toApiError(response, data as ApiErrorBody | null)

  return data as T
}

export function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  return execute<T>(path, options, true)
}

/** Upload via multipart (FormData) com refresh automático em 401. */
export async function apiUpload<T>(
  path: string,
  formData: FormData
): Promise<T> {
  const send = () =>
    fetch(`${API_PREFIX}${path}`, {
      method: "POST",
      body: formData,
      credentials: "same-origin",
      headers: {
        ...(csrfToken() ? { "x-csrf-token": csrfToken() as string } : {}),
      },
    })

  let response = await send()

  if (response.status === 401) {
    const resultado = await refreshSession()
    if (resultado === "renovado") response = await send()
    else if (resultado === "sessao-invalida") encerrarSessao()
  }

  const data: ApiErrorBody | T | null = await response.json().catch(() => null)

  if (!response.ok) throw toApiError(response, data as ApiErrorBody | null)

  return data as T
}
