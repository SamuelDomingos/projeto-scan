import { Injectable, UnauthorizedException } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { PassportStrategy } from "@nestjs/passport"
import type { Request } from "express"
import { ExtractJwt, Strategy } from "passport-jwt"

import type { AuthUser } from "../../../common/types/auth-user"
import { PrismaService } from "../../prisma/prisma.service"
import { ACCESS_COOKIE } from "../auth.constants"

type JwtPayload = {
  sub: string
  email: string
  role: AuthUser["role"]
}

const cookieExtractor = (req: Request): string | null =>
  (req?.cookies?.[ACCESS_COOKIE] as string | undefined) ?? null

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        cookieExtractor,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>("auth.accessSecret"),
    })
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, active: true },
    })

    if (!user || !user.active) {
      throw new UnauthorizedException("Sessão inválida")
    }

    return { id: user.id, email: user.email, role: user.role }
  }
}
