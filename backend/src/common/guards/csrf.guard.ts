import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import type { Request } from "express"

import {
  ACCESS_COOKIE,
  CSRF_COOKIE,
  CSRF_HEADER,
  REFRESH_COOKIE,
} from "../../modules/auth/auth.constants"

const METODOS_SEGUROS = new Set(["GET", "HEAD", "OPTIONS"])

/**
 * Proteção CSRF por "double submit cookie": rotas que alteram estado precisam
 * enviar o header `x-csrf-token` idêntico ao cookie `csrf_token`.
 *
 * Só é aplicada quando `CSRF_ENABLED=true`. No modo padrão, a proteção vem de
 * cookies `SameSite=Lax` + `httpOnly` + allowlist de CORS.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.config.get<boolean>("auth.csrfEnabled")) return true

    const req = context.switchToHttp().getRequest<Request>()
    if (METODOS_SEGUROS.has(req.method)) return true

    // Sem sessão não há o que proteger (ex.: login/registro).
    const temSessao = Boolean(
      req.cookies?.[ACCESS_COOKIE] ?? req.cookies?.[REFRESH_COOKIE],
    )
    if (!temSessao) return true

    const cookie = req.cookies?.[CSRF_COOKIE]
    const header = req.headers[CSRF_HEADER]

    if (!cookie || !header || cookie !== header) {
      throw new ForbiddenException("Token CSRF inválido")
    }

    return true
  }
}
