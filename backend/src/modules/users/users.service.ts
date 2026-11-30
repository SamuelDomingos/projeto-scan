import { ConflictException, Injectable, NotFoundException } from "@nestjs/common"
import { type Prisma, type User } from "@prisma/client"
import { hash, verify } from "@node-rs/argon2"

import { PrismaService } from "../prisma/prisma.service"

export type PublicUser = {
  id: string
  name: string | null
  email: string
  image: string | null
  role: User["role"]
  active: boolean
  emailConfirmedAt: Date | null
  createdAt: Date
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  toPublic(user: User): PublicUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role,
      active: user.active,
      emailConfirmedAt: user.emailConfirmedAt,
      createdAt: user.createdAt,
    }
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email: email.toLowerCase() } })
  }

  async findById(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } })
    if (!user) throw new NotFoundException("Usuário não encontrado")
    return user
  }

  async createWithPassword(input: {
    email: string
    name?: string
    password: string
  }): Promise<User> {
    const email = input.email.toLowerCase()
    const exists = await this.prisma.user.findUnique({ where: { email } })
    if (exists) throw new ConflictException("E-mail já cadastrado")

    const passwordHash = await hash(input.password)

    return this.prisma.user.create({
      data: {
        email,
        name: input.name?.trim() || null,
        passwordHash,
        // Ambiente local: conta já entra confirmada, sem fluxo de e-mail.
        emailConfirmedAt: new Date(),
      },
    })
  }

  verifyPassword(hashValue: string, plain: string): Promise<boolean> {
    return verify(hashValue, plain)
  }

  async setPassword(userId: string, password: string): Promise<void> {
    const passwordHash = await hash(password)
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    })
  }

  async updateProfile(
    userId: string,
    data: { name?: string; image?: string },
  ): Promise<PublicUser> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: data as Prisma.UserUpdateInput,
    })
    return this.toPublic(user)
  }
}
