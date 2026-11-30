import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import type { Role } from "@prisma/client"

import { ROLES_KEY } from "../decorators"
import type { RequestWithUser } from "../types/auth-user"

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ])

    if (!required || required.length === 0) return true

    const { user } = context.switchToHttp().getRequest<RequestWithUser>()

    if (!user || !required.includes(user.role)) {
      throw new ForbiddenException("Acesso negado")
    }

    return true
  }
}
