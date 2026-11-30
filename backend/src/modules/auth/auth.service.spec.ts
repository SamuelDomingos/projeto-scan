import type { User } from "@prisma/client"

import { AuthService } from "./auth.service"

function createService() {
  const users = {
    createWithPassword: jest.fn(),
    findByEmail: jest.fn(),
    verifyPassword: jest.fn().mockResolvedValue(true),
    toPublic: jest.fn(),
  }
  const tokens = {
    signAccessToken: jest.fn().mockResolvedValue("access-token"),
    issueRefreshToken: jest.fn().mockResolvedValue({ raw: "refresh-token" }),
    accessTtlSeconds: 900,
  }
  const prisma = {
    auditLog: { create: jest.fn().mockResolvedValue({ id: "audit1" }) },
  }

  return {
    service: new AuthService(
      users as never,
      tokens as never,
      prisma as never,
    ),
    users,
    tokens,
    prisma,
  }
}

const user = {
  id: "u1",
  email: "voce@empresa.com",
  name: "Seu Nome",
  active: true,
  passwordHash: "hash",
} as User

describe("AuthService", () => {
  it("register cria a sessão do usuário", async () => {
    const { service, users } = createService()
    users.createWithPassword.mockResolvedValue(user)
    users.toPublic.mockReturnValue({ id: "u1" })

    const sessao = await service.register(
      { email: "voce@empresa.com", password: "umaSenhaForte123" },
      { ip: "203.0.113.10", userAgent: "Mozilla/5.0" },
    )

    expect(sessao).toMatchObject({
      user: { id: "u1" },
      accessToken: "access-token",
      refreshToken: "refresh-token",
      expiresIn: 900,
    })
  })

  it("register grava o AuditLog com IP e user-agent", async () => {
    const { service, users, prisma } = createService()
    users.createWithPassword.mockResolvedValue(user)
    users.toPublic.mockReturnValue({ id: "u1" })

    await service.register(
      { email: "voce@empresa.com", password: "umaSenhaForte123" },
      { ip: "::ffff:203.0.113.10", userAgent: "Mozilla/5.0" },
    )

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        userId: "u1",
        action: "AUTH_REGISTER_SUCCESS",
        ip: "203.0.113.10",
        userAgent: "Mozilla/5.0",
        metadata: { provider: "password" },
      },
    })
  })

  it("login grava o AuditLog com IP e user-agent", async () => {
    const { service, users, prisma } = createService()
    users.findByEmail.mockResolvedValue(user)
    users.toPublic.mockReturnValue({ id: "u1" })

    await service.login(
      { email: "voce@empresa.com", password: "umaSenhaForte123" },
      { ip: "203.0.113.10", userAgent: "Mozilla/5.0" },
    )

    expect(users.verifyPassword).toHaveBeenCalledWith("hash", "umaSenhaForte123")
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        userId: "u1",
        action: "AUTH_LOGIN_SUCCESS",
        ip: "203.0.113.10",
        userAgent: "Mozilla/5.0",
        metadata: { provider: "password" },
      },
    })
  })

  it("login não falha quando a auditoria quebra", async () => {
    const { service, users, prisma } = createService()
    users.findByEmail.mockResolvedValue(user)
    users.toPublic.mockReturnValue({ id: "u1" })
    prisma.auditLog.create.mockRejectedValue(new Error("db indisponível"))

    await expect(
      service.login(
        { email: "voce@empresa.com", password: "umaSenhaForte123" },
        { ip: "203.0.113.10" },
      ),
    ).resolves.toMatchObject({ accessToken: "access-token" })
  })

  it("register não falha quando a auditoria quebra", async () => {
    const { service, users, prisma } = createService()
    users.createWithPassword.mockResolvedValue(user)
    users.toPublic.mockReturnValue({ id: "u1" })
    prisma.auditLog.create.mockRejectedValue(new Error("db indisponível"))

    await expect(
      service.register({ email: "voce@empresa.com", password: "umaSenhaForte123" }, {}),
    ).resolves.toMatchObject({ refreshToken: "refresh-token" })
  })
})
