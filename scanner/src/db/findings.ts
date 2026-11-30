import { randomUUID } from "node:crypto"

import { pool } from "./pool"
import type { FindingInput, FindingResumo } from "./tipos"

export async function contarSeveridades(
  scanId: string
): Promise<Record<string, number>> {
  const { rows } = await pool.query<{ severity: string; total: string }>(
    `SELECT severity::text AS severity, COUNT(*)::text AS total
       FROM findings
      WHERE "scanId" = $1::uuid
      GROUP BY severity`,
    [scanId]
  )

  const contagem: Record<string, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
    INFO: 0,
  }

  for (const linha of rows) contagem[linha.severity] = Number(linha.total)
  return contagem
}

export async function inserirFinding(
  scanId: string,
  finding: FindingInput
): Promise<string> {
  const id = randomUUID()
  await pool.query(
    `INSERT INTO findings
       (id, "scanId", title, severity, status, tool, cwe, url, asset,
        description, evidence, remediation, reproduction, raw, "createdAt", "updatedAt")
     VALUES ($1::uuid, $2::uuid, $3, $4, 'OPEN', $5, $6, $7, $8,
             $9, $10, $11, $12, $13::jsonb, NOW(), NOW())`,
    [
      id,
      scanId,
      finding.title.slice(0, 255),
      finding.severity,
      finding.tool,
      finding.cwe ?? null,
      finding.url ?? null,
      finding.asset ?? null,
      finding.description ?? null,
      finding.evidence ?? null,
      finding.remediation ?? null,
      finding.reproduction ?? null,
      finding.raw === undefined ? null : JSON.stringify(finding.raw),
    ]
  )
  return id
}

/** Lê os achados do scan para as regras de correlação. */
export async function listarFindings(scanId: string): Promise<FindingResumo[]> {
  const { rows } = await pool.query<FindingResumo>(
    `SELECT id,
            title,
            severity::text AS severity,
            tool,
            url,
            asset,
            description,
            evidence
       FROM findings
      WHERE "scanId" = $1::uuid
      ORDER BY "createdAt" ASC`,
    [scanId]
  )
  return rows
}

export async function inserirLinkAchados(input: {
  scanId: string
  fromFindingId: string
  toFindingId: string
  relation: string
  rationale?: string | null
}): Promise<void> {
  await pool.query(
    `INSERT INTO finding_links
       (id, "scanId", "fromFindingId", "toFindingId", relation, rationale, "createdAt")
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, NOW())
     ON CONFLICT ("fromFindingId", "toFindingId", relation) DO NOTHING`,
    [
      randomUUID(),
      input.scanId,
      input.fromFindingId,
      input.toFindingId,
      input.relation.slice(0, 40),
      input.rationale ?? null,
    ]
  )
}
