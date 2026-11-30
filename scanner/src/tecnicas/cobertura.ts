import { pool } from "../db"

export function lerCobertura(
  linhas: { technique: string; result: string; reason: string | null }[]
): Map<string, { result: string; reason: string | null }> {
  const mapa = new Map<string, { result: string; reason: string | null }>()
  for (const linha of linhas) {
    // A última execução da técnica vence (ordem desc do banco).
    if (!mapa.has(linha.technique)) mapa.set(linha.technique, linha)
  }
  return mapa
}

export async function carregarCobertura(scanId: string) {
  try {
    const { rows } = await pool.query<{
      technique: string
      result: string
      reason: string | null
    }>(
      `SELECT technique, result, reason
         FROM coverage
        WHERE "scanId" = $1::uuid
        ORDER BY "createdAt" DESC
        LIMIT 300`,
      [scanId]
    )
    return rows
  } catch {
    return []
  }
}
