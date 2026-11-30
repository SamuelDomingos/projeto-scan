import { PrismaClient, Role } from "@prisma/client"
import { hash } from "@node-rs/argon2"

const prisma = new PrismaClient()

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@scan.local"
  const password = process.env.SEED_ADMIN_PASSWORD ?? "scan1234"

  const producao = process.env.NODE_ENV === "production"
  if (producao && (!process.env.SEED_ADMIN_EMAIL || !process.env.SEED_ADMIN_PASSWORD)) {
    throw new Error(
      "Em produção, defina SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD para rodar o seed.",
    )
  }

  const passwordHash = await hash(password)

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      name: "Administrador",
      passwordHash,
      role: Role.ADMIN,
      // Ambiente local: conta já entra confirmada, sem fluxo de e-mail.
      emailConfirmedAt: new Date(),
    },
  })

  // Domínio de laboratório (allowlist do modo lab).
  await prisma.domain.upsert({
    where: { userId_name: { userId: user.id, name: "testphp.vulnweb.com" } },
    update: {},
    create: {
      userId: user.id,
      name: "testphp.vulnweb.com",
      description: "Alvo de laboratório (Acunetix)",
    },
  })

  console.log(
    producao
      ? `✔ Usuário de seed: ${email}`
      : `✔ Usuário de seed: ${email} (senha: ${password})`,
  )
}

main()
  .catch((erro) => {
    console.error(erro)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
