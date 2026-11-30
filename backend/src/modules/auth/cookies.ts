import { randomBytes } from "node:crypto"

import type { CookieOptions, Response } from "express"
import type { ConfigService } from "@nestjs/config"

import {
  ACCESS_COOKIE,
  CSRF_COOKIE,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
} from "./auth.constants"

/** Converte "15m" / "1h" / "30d" / "900s" / "900" em segundos. */
export function emSegundos(ttl: string | number): number {
  if (typeof ttl === "number") return ttl
  const match = /^(\d+)\s*([smhd])?$/.exec(ttl.trim())
  if (!match) return 900
  const valor = parseInt(match[1], 10)
  switch (match[2]) {
    case "d":
      return valor * 86400
    case "h":
      return valor * 3600
    case "m":
      return valor * 60
    default:
      return valor
  }
}

function opcoesBase(config: ConfigService): CookieOptions {
  return {
    httpOnly: true,
    secure: config.get<boolean>("auth.cookieSecure") ?? true,
    sameSite: "lax",
    domain: config.get<string>("auth.cookieDomain"),
  }
}

/** Define os cookies httpOnly de access + refresh (rotação de sessão). */
export function definirCookiesDeSessao(
  res: Response,
  config: ConfigService,
  input: { accessToken: string; refreshToken: string },
): void {
  const base = opcoesBase(config)
  const accessTtl = emSegundos(config.getOrThrow<string>("auth.accessTtl"))
  const refreshDias = config.getOrThrow<number>("auth.refreshTtlDays")

  res.cookie(ACCESS_COOKIE, input.accessToken, {
    ...base,
    path: "/",
    maxAge: accessTtl * 1000,
  })

  res.cookie(REFRESH_COOKIE, input.refreshToken, {
    ...base,
    path: REFRESH_COOKIE_PATH,
    maxAge: refreshDias * 86400 * 1000,
  })

  // Double-submit CSRF: o frontend lê este cookie e devolve no header.
  res.cookie(CSRF_COOKIE, randomBytes(32).toString("base64url"), {
    ...base,
    httpOnly: false,
    path: "/",
    maxAge: refreshDias * 86400 * 1000,
  })
}

/** Remove todos os cookies de sessão. */
export function limparCookiesDeSessao(res: Response, config: ConfigService): void {
  const base = opcoesBase(config)
  res.clearCookie(ACCESS_COOKIE, { ...base, path: "/" })
  res.clearCookie(REFRESH_COOKIE, { ...base, path: REFRESH_COOKIE_PATH })
  res.clearCookie(CSRF_COOKIE, {
    ...base,
    httpOnly: false,
    path: "/",
  })
}
