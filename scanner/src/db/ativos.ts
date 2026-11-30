import { randomUUID } from "node:crypto"

import { pool } from "./pool"
import type { AtivoRow, TipoAtivo } from "./tipos"

/**
 * Nó do grafo de ativos. A chave natural é ("scanId", type, value);
 * repetir o mesmo ativo apenas atualiza metadata e parentId.
 */
export async function upsertAsset(
  scanId: string,
  type: TipoAtivo,
  value: string,
  parentId: string | null,
  metadata?: unknown
): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO assets (id, "scanId", "parentId", type, value, metadata, "createdAt")
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::"AssetType", $5, $6::jsonb, NOW())
     ON CONFLICT ("scanId", type, value) DO UPDATE
       SET metadata = EXCLUDED.metadata,
           "parentId" = COALESCE(EXCLUDED."parentId", assets."parentId")
     RETURNING id`,
    [
      randomUUID(),
      scanId,
      parentId,
      type,
      value.slice(0, 512),
      metadata === undefined ? null : JSON.stringify(metadata),
    ]
  )
  return rows[0]?.id ?? ""
}

export async function listarAtivos(
  scanId: string,
  tipo?: TipoAtivo
): Promise<AtivoRow[]> {
  const { rows } = await pool.query<AtivoRow>(
    `SELECT id, type::text AS type, value, "parentId", metadata
       FROM assets
      WHERE "scanId" = $1::uuid
        AND ($2::text IS NULL OR type::text = $2::text)
      ORDER BY "createdAt" ASC`,
    [scanId, tipo ?? null]
  )
  return rows
}

export async function inserirObservacao(input: {
  scanId: string
  assetId?: string | null
  tool: string
  summary: string
  data?: unknown
}): Promise<string> {
  const id = randomUUID()
  await pool.query(
    `INSERT INTO observations (id, "scanId", "assetId", tool, summary, data, "createdAt")
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::jsonb, NOW())`,
    [
      id,
      input.scanId,
      input.assetId ?? null,
      input.tool.slice(0, 40),
      input.summary,
      input.data === undefined ? null : JSON.stringify(input.data),
    ]
  )
  return id
}
