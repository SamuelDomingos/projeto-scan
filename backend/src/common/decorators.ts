import {
  SetMetadata,
  createParamDecorator,
  type ExecutionContext,
} from "@nestjs/common"
import type { Role } from "@prisma/client"

import type { AuthUser, RequestWithUser } from "./types/auth-user"

export const IS_PUBLIC_KEY = "isPublic"
/** Marca uma rota como pública (pula o AccessTokenGuard). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true)

export const ROLES_KEY = "roles"
/** Restringe a rota a determinados papéis. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles)

/** Injeta o usuário autenticado no handler. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest<RequestWithUser>().user,
)
