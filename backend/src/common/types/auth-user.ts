import type { Role } from "@prisma/client"
import type { Request } from "express"

/** Usuário autenticado anexado à requisição (derivado do access token). */
export type AuthUser = {
  id: string
  email: string
  role: Role
}

export type RequestWithUser = Request & { user?: AuthUser }
