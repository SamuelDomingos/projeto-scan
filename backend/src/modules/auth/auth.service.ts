import { Injectable, Logger, UnauthorizedException } from "@nestjs/common"
import { type User } from "@prisma/client"

import { normalizeIp } from "../../common/utils/ip.util"
import { PrismaService } from "../prisma/prisma.service"
import { UsersService, type PublicUser } from "../users/users.service"
import { ChangePasswordDto, LoginDto, RegisterDto } from "./dto/auth.dto"
import { TokenService, type SessionMeta } from "./token.service"

export type Sessao = {
  user: PublicUser
  accessToken: string
  refreshToken: string
  expiresIn: number
}

type AuthAuditAction = "AUTH_LOGIN_SUCCESS" | "AUTH_REGISTER_SUCCESS"

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)

  constructor(
    private readonly users: UsersService,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  /** Registra o evento de autenticação sem afetar o fluxo principal. */
  private async audit(action: AuthAuditAction, userId: string, meta: SessionMeta) {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId,
          action,
          ip: normalizeIp(meta.ip),
          userAgent: meta.userAgent?.trim() || null,
          metadata: { provider: "password" },
        },
      })
    } catch (error) {
      const motivo = error instanceof Error ? error.message : String(error)
      this.logger.warn(`Falha ao registrar ${action} de ${userId}: ${motivo}`)
    }
  }

  /** Cria a sessão (access + refresh) para um usuário já carregado. */
  async sessaoPara(user: User, meta: SessionMeta): Promise<Sessao> {
    if (!user.active) {
      throw new UnauthorizedException("Conta suspensa")
    }

    const accessToken = await this.tokens.signAccessToken(user)
    const refresh = await this.tokens.issueRefreshToken(user.id, meta)

    return {
      user: this.users.toPublic(user),
      accessToken,
      refreshToken: refresh.raw,
      expiresIn: this.tokens.accessTtlSeconds,
    }
  }

  async register(dto: RegisterDto, meta: SessionMeta): Promise<Sessao> {
    const user = await this.users.createWithPassword(dto)

    const sessao = await this.sessaoPara(user, meta)
    await this.audit("AUTH_REGISTER_SUCCESS", user.id, meta)
    return sessao
  }

  async login(dto: LoginDto, meta: SessionMeta): Promise<Sessao> {
    const user = await this.users.findByEmail(dto.email)

    // Mesma mensagem para usuário inexistente e senha errada (evita enumeração).
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException("Credenciais inválidas")
    }

    const senhaOk = await this.users.verifyPassword(user.passwordHash, dto.password)
    if (!senhaOk) {
      throw new UnauthorizedException("Credenciais inválidas")
    }

    const sessao = await this.sessaoPara(user, meta)
    await this.audit("AUTH_LOGIN_SUCCESS", user.id, meta)
    return sessao
  }

  async refresh(rawToken: string | undefined, meta: SessionMeta): Promise<Sessao> {
    if (!rawToken) throw new UnauthorizedException("Sessão inválida")

    const { userId, refreshToken } = await this.tokens.rotateRefreshToken(
      rawToken,
      meta,
    )
    const user = await this.users.findById(userId)
    const accessToken = await this.tokens.signAccessToken(user)

    return {
      user: this.users.toPublic(user),
      accessToken,
      refreshToken,
      expiresIn: this.tokens.accessTtlSeconds,
    }
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (rawToken) await this.tokens.revokeRefreshToken(rawToken)
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await this.users.findById(userId)

    if (user.passwordHash) {
      const ok = await this.users.verifyPassword(user.passwordHash, dto.currentPassword)
      if (!ok) throw new UnauthorizedException("Senha atual incorreta")
    }

    await this.users.setPassword(userId, dto.newPassword)
    // Encerra todas as outras sessões após trocar a senha.
    await this.tokens.revokeAllForUser(userId)
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId)
    return this.users.toPublic(user)
  }
}
