import { Injectable, NestMiddleware } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import type { NextFunction, Request, Response } from "express"

import { CSRF_COOKIE, REFRESH_COOKIE_PATH } from "../../modules/auth/auth.constants"
import { generateOpaqueToken } from "../utils/crypto.util"

/**
 * Garante que exista um cookie `csrf_token` (legível por JS) para o padrão
 * double-submit. Só atua quando o CSRF está habilitado.
 */
@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  constructor(private readonly config: ConfigService) {}

  use(_req: Request, res: Response, next: NextFunction): void {
    if (!this.config.get<boolean>("auth.csrfEnabled")) return next()

    if (!_req.cookies?.[CSRF_COOKIE]) {
      res.cookie(CSRF_COOKIE, generateOpaqueToken(24), {
        httpOnly: false,
        secure: this.config.get<boolean>("auth.cookieSecure") ?? true,
        sameSite: "lax",
        path: REFRESH_COOKIE_PATH,
        domain: this.config.get<string>("auth.cookieDomain"),
      })
    }

    next()
  }
}
