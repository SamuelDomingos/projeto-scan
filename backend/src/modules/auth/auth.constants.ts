/** Nomes de cookie e header usados pela autenticação. */
export const ACCESS_COOKIE = "access_token"
export const REFRESH_COOKIE = "refresh_token"
export const CSRF_COOKIE = "csrf_token"
export const CSRF_HEADER = "x-csrf-token"

/**
 * O refresh cookie precisa ser enviado tanto para o backend direto (`/v1/auth`)
 * quanto para o proxy same-origin (`/api/v1/auth`). Path `/` cobre os dois;
 * o cookie continua httpOnly e SameSite=Lax.
 */
export const REFRESH_COOKIE_PATH = "/"
