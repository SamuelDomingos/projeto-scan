import { cookies } from "next/headers"

import { ACCESS_COOKIE, REFRESH_COOKIE } from "./config"

/** Lê o access token do cookie httpOnly (uso em Server Components). */
export async function getAccessToken(): Promise<string | undefined> {
  const store = await cookies()
  return store.get(ACCESS_COOKIE)?.value
}

/** Lê o refresh token do cookie httpOnly (uso em Server Components). */
export async function getRefreshToken(): Promise<string | undefined> {
  const store = await cookies()
  return store.get(REFRESH_COOKIE)?.value
}

/** Indica se existe alguma sessão (access ou refresh) no servidor. */
export async function temSessao(): Promise<boolean> {
  const store = await cookies()
  return Boolean(store.get(ACCESS_COOKIE) ?? store.get(REFRESH_COOKIE))
}
