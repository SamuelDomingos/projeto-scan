import { UnauthorizedException } from "@nestjs/common"
import type { ConfigService } from "@nestjs/config"
import type { JwtService } from "@nestjs/jwt"

import { sha256Hex } from "../../common/utils/crypto.util"
import type { PrismaService } from "../prisma/prisma.service"
import { TokenService } from "./token.service"

const DIA = 86400 * 1000

function criarServico() {
  const jwt = {
    signAsync: jest.fn().mockResolvedValue("jwt-access"),
  } as unknown as JwtService

  const config = {
    getOrThrow: jest.fn((chave: string) => {
      if (chave === "auth.accessTtl") return "15m"
      if (chave === "auth.refreshTtlDays") return 30
      throw new Error(`chave inesperada: ${chave}`)
    }),
  } as unknown as ConfigService

  const prisma = {
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  } as unknown as PrismaService

  return { servico: new TokenService(jwt, config, prisma), jwt, prisma }
}

describe("TokenService", () => {
  it("assina o access token com sub/email/role", async () => {
    const { servico, jwt } = criarServico()

    await servico.signAccessToken({
      id: "u1",
      email: "a@b.com",
      role: "USER",
    } as never)

    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: "u1",
      email: "a@b.com",
      role: "USER",
    })
  })

  it("emite refresh token guardando apenas o hash e com TTL de 30 dias", async () => {
    const { servico, prisma } = criarServico()
    const criar = prisma.refreshToken.create as jest.Mock
    criar.mockResolvedValue({ id: "r1" })

    const resultado = await servico.issueRefreshToken("u1", { ip: "127.0.0.1" })

    expect(criar).toHaveBeenCalledTimes(1)
    const dados = criar.mock.calls[0][0].data
    expect(dados.tokenHash).toBe(sha256Hex(resultado.raw))
    expect(dados.tokenHash).not.toBe(resultado.raw)
    expect(dados.userId).toBe("u1")
    expect(dados.familyId).toBeTruthy()
    const esperado = Date.now() + 30 * DIA
    expect(Math.abs(resultado.expiresAt.getTime() - esperado)).toBeLessThan(5000)
  })

  it("rotate: token inexistente -> Unauthorized", async () => {
    const { servico, prisma } = criarServico()
    ;(prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(null)

    await expect(servico.rotateRefreshToken("raw", {})).rejects.toBeInstanceOf(
      UnauthorizedException,
    )
  })

  it("rotate: token revogado -> revoga a família (reuse detection) e Unauthorized", async () => {
    const { servico, prisma } = criarServico()
    ;(prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue({
      id: "r1",
      userId: "u1",
      familyId: "fam-1",
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + DIA),
    })

    await expect(servico.rotateRefreshToken("raw", {})).rejects.toBeInstanceOf(
      UnauthorizedException,
    )
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: "fam-1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    })
  })

  it("rotate: token expirado -> Unauthorized", async () => {
    const { servico, prisma } = criarServico()
    ;(prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue({
      id: "r1",
      userId: "u1",
      familyId: "fam-1",
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1000),
    })

    await expect(servico.rotateRefreshToken("raw", {})).rejects.toBeInstanceOf(
      UnauthorizedException,
    )
  })

  it("rotate: token válido -> cria o novo na mesma família e revoga o antigo", async () => {
    const { servico, prisma } = criarServico()
    ;(prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue({
      id: "r1",
      userId: "u1",
      familyId: "fam-1",
      revokedAt: null,
      expiresAt: new Date(Date.now() + DIA),
    })
    ;(prisma.refreshToken.create as jest.Mock).mockResolvedValue({ id: "r2" })

    const resultado = await servico.rotateRefreshToken("raw-antigo", {})

    expect(resultado.userId).toBe("u1")
    expect(resultado.refreshToken).toBeTruthy()
    expect(prisma.refreshToken.update).toHaveBeenCalledWith({
      where: { id: "r1" },
      data: { revokedAt: expect.any(Date), replacedById: "r2" },
    })
  })

  it("revokeAllForUser revoga os tokens ativos do usuário", async () => {
    const { servico, prisma } = criarServico()

    await servico.revokeAllForUser("u1")

    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    })
  })
})
