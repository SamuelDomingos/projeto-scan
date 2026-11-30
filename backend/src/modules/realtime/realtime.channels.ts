import { BadRequestException, ForbiddenException } from "@nestjs/common"

export const PREFIXOS_CANAL = ["scan", "user"] as const

const PREFIXO_USUARIO = "user:"

export const MAX_CANAIS = 20

const PADRAO_CANAL = new RegExp(
  `^(?:${PREFIXOS_CANAL.join("|")}):[A-Za-z0-9_-]+(?::[A-Za-z0-9_-]+)?$`
)

/** Valida/normaliza a lista `channels` (separada por vírgulas) do SSE. */
export function parseChannels(raw?: string): string[] {
  if (!raw) return []

  const tokens = raw
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean)

  if (tokens.length === 0) return []

  const canais = [...new Set(tokens)]

  if (canais.length > MAX_CANAIS) {
    throw new BadRequestException(
      `Máximo de ${MAX_CANAIS} canais por conexão.`
    )
  }

  for (const canal of canais) {
    if (!PADRAO_CANAL.test(canal)) {
      throw new BadRequestException(
        `Canal inválido: "${canal}". Prefixos permitidos: ${PREFIXOS_CANAL.join(
          ", "
        )}.`
      )
    }
  }

  return canais
}

/**
 * Canais `user:<id>` são privados: só o próprio usuário autenticado pode
 * assiná-los. Os demais canais seguem sem checagem de dono.
 */
export function assertCanaisDoUsuario(
  canais: string[],
  userId?: string
): void {
  for (const canal of canais) {
    if (!canal.startsWith(PREFIXO_USUARIO)) continue
    if (userId && canal === `${PREFIXO_USUARIO}${userId}`) continue

    throw new ForbiddenException(
      "Canal de usuário não pertence à sessão autenticada."
    )
  }
}
