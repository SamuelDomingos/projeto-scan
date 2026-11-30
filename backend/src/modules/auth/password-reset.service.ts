import { BadRequestException, Injectable, Logger } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"

import { generateOpaqueToken, sha256Hex } from "../../common/utils/crypto.util"
import { PrismaService } from "../prisma/prisma.service"
import { UsersService } from "../users/users.service"
import type { ResetPasswordDto } from "./dto/auth.dto"
import { TokenService } from "./token.service"

/** Validade do link de recuperação: 1 hora. */
const TEMPO_VALIDADE_MS = 60 * 60 * 1000

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly tokens: TokenService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Solicita recuperação de senha. Responde sempre da mesma forma para
   * contas inexistentes (evita enumeração). Ambiente local: o link é
   * impresso no console do backend, sem envio de e-mail.
   */
  async solicitar(email: string): Promise<void> {
    const user = await this.users.findByEmail(email)
    if (!user) return

    const raw = generateOpaqueToken(32)

    // Um link novo invalida os anteriores ainda não usados.
    await this.prisma.passwordResetToken.deleteMany({
      where: { userId: user.id, usedAt: null },
    })
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256Hex(raw),
        expiresAt: new Date(Date.now() + TEMPO_VALIDADE_MS),
      },
    })

    const frontendUrl = this.config.getOrThrow<string>("frontendUrl")
    const link = `${frontendUrl}/auth?etapa=redefinir&token=${raw}`

    // Sem e-mail no MVP: o operador local lê o link no terminal.
    this.logger.log(`Link de recuperação para ${user.email}: ${link}`)
  }

  /** Troca a senha pelo token, consome o link e encerra todas as sessões. */
  async redefinir(dto: ResetPasswordDto): Promise<void> {
    const registro = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256Hex(dto.token) },
    })

    const invalido =
      !registro || registro.usedAt !== null || registro.expiresAt.getTime() < Date.now()

    if (invalido) {
      throw new BadRequestException("Link de recuperação inválido ou expirado")
    }

    // Consome o token antes de trocar a senha (uso único mesmo em corrida).
    const consumido = await this.prisma.passwordResetToken.updateMany({
      where: { id: registro.id, usedAt: null },
      data: { usedAt: new Date() },
    })
    if (consumido.count === 0) {
      throw new BadRequestException("Link de recuperação inválido ou expirado")
    }

    await this.users.setPassword(registro.userId, dto.password)
    await this.tokens.revokeAllForUser(registro.userId)
  }
}
