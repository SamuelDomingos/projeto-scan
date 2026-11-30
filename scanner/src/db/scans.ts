import { randomUUID } from "node:crypto"

import { pool } from "./pool"
import type { ScanRow } from "./tipos"

export async function carregarScan(
  scanId: string,
  userId: string
): Promise<ScanRow | null> {
  const { rows } = await pool.query<ScanRow>(
    `SELECT s.id,
            s."userId" AS "userId",
            s."domainId" AS "domainId",
            s.target,
            s.profile,
            s.mode::text AS mode,
            s.status::text AS status,
            s.intensity,
            s."scanType" AS "scanType",
            s.egress,
            s."authorizationConfirmed" AS "authorizationConfirmed",
            s."authorizationExploit" AS "authorizationExploit",
            s."authorizationBusinessLogic" AS "authorizationBusinessLogic",
            s."loginUser" AS "loginUser",
            s."loginPass" AS "loginPass",
            s."loginUser2" AS "loginUser2",
            s."loginPass2" AS "loginPass2",
            s."resumeFrom" AS "resumeFrom",
            s."resumeOf" AS "resumeOf",
            d.name AS "domainName"
       FROM scans s
       JOIN domains d ON d.id = s."domainId"
      WHERE s.id = $1::uuid AND s."userId" = $2::uuid
      LIMIT 1`,
    [scanId, userId]
  )
  return rows[0] ?? null
}

/** Marca o scan como em execução só se ainda estiver na fila. */
export async function iniciarScan(scanId: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `UPDATE scans
        SET status = 'RUNNING',
            "startedAt" = COALESCE("startedAt", NOW()),
            "updatedAt" = NOW()
      WHERE id = $1::uuid AND status = 'QUEUED'`,
    [scanId]
  )
  return (rowCount ?? 0) > 0
}

/** Marca a última etapa pesada concluída (checkpoint de retomada). */
export async function marcarEtapa(scanId: string, etapa: string): Promise<void> {
  await pool
    .query(`UPDATE scans SET "resumeFrom" = $2 WHERE id = $1::uuid`, [scanId, etapa])
    .catch(() => undefined)
}

export async function scanCancelado(scanId: string): Promise<boolean> {
  const { rows } = await pool.query<{ status: string }>(
    `SELECT status::text AS status FROM scans WHERE id = $1::uuid`,
    [scanId]
  )
  return rows[0]?.status === "CANCELLED"
}

/**
 * Marca scans que ficaram em RUNNING quando o worker caiu/reiniciou como
 * FAILED, para a UI não exibir "em execução" para sempre.
 */
export async function falharScansOrfaos(): Promise<number> {
  const { rowCount } = await pool.query(
    `UPDATE scans
        SET status = 'FAILED',
            error = 'Worker reiniciado durante a execução',
            "finishedAt" = NOW(),
            "updatedAt" = NOW()
      WHERE status = 'RUNNING'`
  )
  return rowCount ?? 0
}

export async function atualizarStats(
  scanId: string,
  stats: Record<string, unknown>
): Promise<void> {
  await pool.query(
    `UPDATE scans SET stats = $2::jsonb, "updatedAt" = NOW() WHERE id = $1::uuid`,
    [scanId, JSON.stringify(stats)]
  )
}

export async function finalizarScan(
  scanId: string,
  status: "COMPLETED" | "FAILED",
  score: number | null,
  error: string | null
): Promise<void> {
  await pool.query(
    `UPDATE scans
        SET status = $2,
            score = $3,
            error = $4,
            "finishedAt" = NOW(),
            "updatedAt" = NOW()
      WHERE id = $1::uuid AND status <> 'CANCELLED'`,
    [scanId, status, score, error]
  )
}

export async function inserirEvento(input: {
  scanId: string
  type: string
  step?: string | null
  message: string
  severity?: string | null
  metadata?: unknown
}): Promise<{ id: string; createdAt: Date }> {
  const id = randomUUID()
  const { rows } = await pool.query<{ createdAt: Date }>(
    `INSERT INTO scan_events
       (id, "scanId", type, step, message, severity, metadata, "createdAt")
     VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::jsonb, NOW())
     RETURNING "createdAt"`,
    [
      id,
      input.scanId,
      input.type,
      input.step ?? null,
      input.message,
      input.severity ?? null,
      input.metadata === undefined ? null : JSON.stringify(input.metadata),
    ]
  )
  return { id, createdAt: rows[0]?.createdAt ?? new Date() }
}
