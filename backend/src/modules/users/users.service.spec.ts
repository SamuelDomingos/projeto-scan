import { ConflictException, NotFoundException } from "@nestjs/common"
import { verify } from "@node-rs/argon2"

import type { PrismaService } from "../prisma/prisma.service"
import { UsersService } from "./users.service"

function criarServico() {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  } as unknown as PrismaService

  return { servico: new UsersService(prisma), prisma }
}

const usuario = (over: Record<string, unknown> = {}) => ({
  id: "u1",
  email: "a@b.com",
  name: "A",
  passwordHash: null,
  image: null,
  role: "MEMBER",
  active: true,
  emailConfirmedAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over,
})

describe("UsersService", () => {
  it("createWithPassword rejeita e-mail já cadastrado", async () => {
    const { servico, prisma } = criarServico()
    ;(prisma.user.findUnique as jest.Mock).mockResolvedValue(usuario())

    await expect(
      servico.createWithPassword({ email: "a@b.com", password: "senha123" }),
    ).rejects.toBeInstanceOf(ConflictException)
  })

  it("createWithPassword guarda o hash (nunca a senha) e normaliza o e-mail", async () => {
    const { servico, prisma } = criarServico()
    ;(prisma.user.findUnique as jest.Mock).mockResolvedValue(null)
    ;(prisma.user.create as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve(usuario({ email: data.email })),
    )

    await servico.createWithPassword({
      email: "A@B.com",
      password: "senha123",
      name: "A",
    })

    const dados = (prisma.user.create as jest.Mock).mock.calls[0][0].data
    expect(dados.email).toBe("a@b.com")
    expect(dados.passwordHash).not.toBe("senha123")
    expect(dados.emailConfirmedAt).toBeInstanceOf(Date)
    await expect(verify(dados.passwordHash, "senha123")).resolves.toBe(true)
  })

  it("verifyPassword valida corretamente", async () => {
    const { servico, prisma } = criarServico()
    ;(prisma.user.findUnique as jest.Mock).mockResolvedValue(null)
    ;(prisma.user.create as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve(usuario({ passwordHash: data.passwordHash })),
    )

    const criado = await servico.createWithPassword({
      email: "a@b.com",
      password: "senha123",
    })

    await expect(
      servico.verifyPassword(criado.passwordHash as string, "senha123"),
    ).resolves.toBe(true)
    await expect(
      servico.verifyPassword(criado.passwordHash as string, "errada"),
    ).resolves.toBe(false)
  })

  it("findById lança NotFound quando não existe", async () => {
    const { servico, prisma } = criarServico()
    ;(prisma.user.findUnique as jest.Mock).mockResolvedValue(null)

    await expect(servico.findById("u1")).rejects.toBeInstanceOf(NotFoundException)
  })

  it("setPassword atualiza com hash novo", async () => {
    const { servico, prisma } = criarServico()
    ;(prisma.user.update as jest.Mock).mockResolvedValue(usuario())

    await servico.setPassword("u1", "novaSenha123")

    const dados = (prisma.user.update as jest.Mock).mock.calls[0][0].data
    expect(dados.passwordHash).not.toBe("novaSenha123")
    await expect(verify(dados.passwordHash, "novaSenha123")).resolves.toBe(true)
  })
})
