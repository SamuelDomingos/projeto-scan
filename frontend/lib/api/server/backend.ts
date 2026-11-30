import { API_URL } from "./config"

function normalizar(path: string): string {
  return path.startsWith("/") ? path : `/${path}`
}

/** Monta a URL absoluta do backend a partir de um caminho relativo. */
export function backendUrl(path: string): string {
  return `${API_URL}${normalizar(path)}`
}

/** fetch server-side contra o backend (sem cache). */
export function backendFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  return fetch(backendUrl(path), { ...init, cache: "no-store" })
}
