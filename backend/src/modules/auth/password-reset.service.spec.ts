import type { ConfigService } from "@nestjs/config"
import { BadRequestException, Logger } from "@nestjs/common"

import { sha256Hex } from "../../common/utils/crypto.util"
import type { PrismaService } from "../prisma/prisma.service"
import type { UsersService } from "../users/users.service"
import { PasswordResetService } from "./password-reset.service"
import type { TokenService } from "./token.service"

function criarServico() {
  const prisma = {
    passwordResetToken: {
      findUnique: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
      updateMany: jest.fn(),
    },
  }

  const users = {
    findByEmail: jest.fn(),
    setPassword: jest.fn(),
  }
  const tokens = { revokeAllForUser: jest.fn() }
  const config = {
    getOrThrow: jest.fn().mockReturnValue("http://localhost:3000"),
  }

  const servico = new PasswordResetService(
    prisma as unknown as PrismaService,
    users as unknown as UsersService,
    tokens as unknown as TokenService,
    config as unknown as ConfigService,
  )

  return { servico, prisma, users, tokens }
}

const tokenBruto = "token-bruto-base64url-1234567890"

describe("PasswordResetService", () => {
  describe("solicitar", () => {
    it("não faz nada para e-mail inexistente (anti-enumeração)", async () => {
      const { servico, prisma, users } = criarServico()
      ;(users.findByEmail as jest.Mock).mockResolvedValue(null)

      await servico.solicitar("nao@existe.com")

      expect(prisma.passwordResetToken.create).not.toHaveBeenCalled()
    })

    it("cria o token guardado apenas como hash e imprime o link no console", async () => {
      const { servico, prisma, users } = criarServico()
      const log = jest.spyOn(Logger.prototype, "log").mockImplementation()
      ;(users.findByEmail as jest.Mock).mockResolvedValue({
        id: "u1",
        email: "a@b.com",
      })
      ;(prisma.passwordResetToken.deleteMany as jest.Mock).mockResolvedValue({
        count: 0,
      })
      ;(prisma.passwordResetToken.create as jest.Mock).mockResolvedValue({})

      await servico.solicitar("a@b.com")

      const dados = (prisma.passwordResetToken.create as jest.Mock).mock.calls[0][0]
        .data
      expect(dados.userId).toBe("u1")
      expect(dados.tokenHash).toMatch(/^[0-9a-f]{64}$/)
      expect(dados.expiresAt.getTime()).toBeGreaterThan(Date.now())
      expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: "u1", usedAt: null },
      })

      expect(log).toHaveBeenCalledTimes(1)
      expect(String(log.mock.calls[0][0])).toContain(
        "http://localhost:3000/auth?etapa=redefinir&token=",
      )
      log.mockRestore()
    })
  })

  describe("redefinir", () => {
    const registroValido = () => ({
      id: "t1",
      userId: "u1",
      tokenHash: sha256Hex(tokenBruto),
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    })

    it("rejeita token inexistente", async () => {
      const { servico, prisma } = criarServico()
      ;(prisma.passwordResetToken.findUnique as jest.Mock).mockResolvedValue(null)

      await expect(
        servico.redefinir({ token: tokenBruto, password: "novaSenha123" }),
      ).rejects.toBeInstanceOf(BadRequestException)
      expect(prisma.passwordResetToken.updateMany).not.toHaveBeenCalled()
    })

    it("rejeita token expirado", async () => {
      const { servico, prisma, users } = criarServico()
      ;(prisma.passwordResetToken.findUnique as jest.Mock).mockResolvedValue({
        ...registroValido(),
        expiresAt: new Date(Date.now() - 1000),
      })

      await expect(
        servico.redefinir({ token: tokenBruto, password: "novaSenha123" }),
      ).rejects.toBeInstanceOf(BadRequestException)
      expect(users.setPassword).not.toHaveBeenCalled()
    })

    it("rejeita token já usado", async () => {
      const { servico, prisma, users } = criarServico()
      ;(prisma.passwordResetToken.findUnique as jest.Mock).mockResolvedValue({
        ...registroValido(),
        usedAt: new Date(),
      })

      await expect(
        servico.redefinir({ token: tokenBruto, password: "novaSenha123" }),
      ).rejects.toBeInstanceOf(BadRequestException)
      expect(users.setPassword).not.toHaveBeenCalled()
    })

    it("troca a senha, consome o token e revoga todas as sessões", async () => {
      const { servico, prisma, users, tokens } = criarServico()
      ;(prisma.passwordResetToken.findUnique as jest.Mock).mockResolvedValue(
        registroValido(),
      )
      ;(prisma.passwordResetToken.updateMany as jest.Mock).mockResolvedValue({
        count: 1,
      })
      ;(users.setPassword as jest.Mock).mockResolvedValue(undefined)
      ;(tokens.revokeAllForUser as jest.Mock).mockResolvedValue(undefined)

      await servico.redefinir({ token: tokenBruto, password: "novaSenha123" })

      expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { id: "t1", usedAt: null },
        data: { usedAt: expect.any(Date) },
      })
      expect(users.setPassword).toHaveBeenCalledWith("u1", "novaSenha123")
      expect(tokens.revokeAllForUser).toHaveBeenCalledWith("u1")
    })

    it("falha quando outra requisição consumiu o token antes", async () => {
      const { servico, prisma, users } = criarServico()
      ;(prisma.passwordResetToken.findUnique as jest.Mock).mockResolvedValue(
        registroValido(),
      )
      ;(prisma.passwordResetToken.updateMany as jest.Mock).mockResolvedValue({
        count: 0,
      })

      await expect(
        servico.redefinir({ token: tokenBruto, password: "novaSenha123" }),
      ).rejects.toBeInstanceOf(BadRequestException)
      expect(users.setPassword).not.toHaveBeenCalled()
    })
  })
})
