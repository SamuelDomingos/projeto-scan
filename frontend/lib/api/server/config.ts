/**
 * Configuração server-side da camada de API. `API_URL` é consumido apenas no
 * servidor (proxy em `app/api/[...path]`), nunca exposto ao navegador.
 */
export const API_URL = process.env.API_URL ?? "http://localhost:3333"

export const ACCESS_COOKIE = "access_token"
export const REFRESH_COOKIE = "refresh_token"
export const CSRF_COOKIE = "csrf_token"
export const CSRF_HEADER = "x-csrf-token"
