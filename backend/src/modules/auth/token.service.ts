import { Injectable, UnauthorizedException } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { JwtService } from "@nestjs/jwt"
import type { User } from "@prisma/client"
import { randomUUID } from "node:crypto"

import { generateOpaqueToken, sha256Hex } from "../../common/utils/crypto.util"
import { PrismaService } from "../prisma/prisma.service"
import { emSegundos } from "./cookies"

export type SessionMeta = { userAgent?: string; ip?: string }

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  get accessTtlSeconds(): number {
    return emSegundos(this.config.getOrThrow<string>("auth.accessTtl"))
  }

  signAccessToken(user: Pick<User, "id" | "email" | "role">): Promise<string> {
    return this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    })
  }

  /** Emite um refresh token opaco (guardando apenas o hash) numa família. */
  async issueRefreshToken(
    userId: string,
    meta: SessionMeta,
    familyId: string = randomUUID(),
  ): Promise<{ id: string; raw: string; expiresAt: Date }> {
    const raw = generateOpaqueToken(48)
    const dias = this.config.getOrThrow<number>("auth.refreshTtlDays")
    const expiresAt = new Date(Date.now() + dias * 86400 * 1000)

    const registro = await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: sha256Hex(raw),
        familyId,
        expiresAt,
        userAgent: meta.userAgent,
        ip: meta.ip,
      },
    })

    return { id: registro.id, raw, expiresAt }
  }

  /**
   * Rotaciona um refresh token. Se um token já revogado for reapresentado,
   * trata como roubo e revoga toda a família (reuse detection).
   */
  async rotateRefreshToken(
    raw: string,
    meta: SessionMeta,
  ): Promise<{ userId: string; refreshToken: string }> {
    const registro = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256Hex(raw) },
    })

    if (!registro) throw new UnauthorizedException("Sessão inválida")

    if (registro.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: registro.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      throw new UnauthorizedException("Sessão expirada")
    }

    if (registro.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException("Sessão expirada")
    }

    const novo = await this.issueRefreshToken(registro.userId, meta, registro.familyId)

    await this.prisma.refreshToken.update({
      where: { id: registro.id },
      data: { revokedAt: new Date(), replacedById: novo.id },
    })

    return { userId: registro.userId, refreshToken: novo.raw }
  }

  async revokeRefreshToken(raw: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256Hex(raw), revokedAt: null },
      data: { revokedAt: new Date() },
    })
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
  }
}
