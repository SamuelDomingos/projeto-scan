import { randomUUID } from "node:crypto"

import { pool } from "./pool"
import type { StatusHipotese, StatusTeste, TipoEvidencia } from "./tipos"

export async function inserirHipotese(input: {
  scanId: string
  assetId?: string | null
  technique: string
  rationale: string
  confidence?: number | null
  status?: StatusHipotese
}): Promise<string> {
  const id = randomUUID()
  await pool.query(
    `INSERT INTO hypotheses
       (id, "scanId", "assetId", technique, rationale, status, confidence, "createdAt", "updatedAt")
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::"HypothesisStatus", $7, NOW(), NOW())`,
    [
      id,
      input.scanId,
      input.assetId ?? null,
      input.technique.slice(0, 80),
      input.rationale,
      input.status ?? "PENDING",
      input.confidence ?? null,
    ]
  )
  return id
}

export async function atualizarStatusHipotese(
  hypothesisId: string,
  status: StatusHipotese
): Promise<void> {
  await pool.query(
    `UPDATE hypotheses
        SET status = $2::"HypothesisStatus",
            "updatedAt" = NOW()
      WHERE id = $1::uuid`,
    [hypothesisId, status]
  )
}

export async function inserirTestRun(input: {
  scanId: string
  hypothesisId?: string | null
  tool: string
  command?: string | null
  args: string[]
  status: StatusTeste
  exitCode: number | null
  stdout: string
  stderr: string
  durationMs: number
  startedAt: Date
  finishedAt: Date
}): Promise<string> {
  const id = randomUUID()
  await pool.query(
    `INSERT INTO test_runs
       (id, "scanId", "hypothesisId", tool, command, args, status, "exitCode",
        stdout, stderr, "durationMs", "startedAt", "finishedAt", "createdAt")
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::jsonb, $7::"TestStatus", $8,
             $9, $10, $11, $12, $13, NOW())`,
    [
      id,
      input.scanId,
      input.hypothesisId ?? null,
      input.tool.slice(0, 40),
      input.command ?? null,
      JSON.stringify(input.args),
      input.status,
      input.exitCode,
      input.stdout,
      input.stderr,
      input.durationMs,
      input.startedAt,
      input.finishedAt,
    ]
  )
  return id
}

export async function inserirEvidencia(input: {
  scanId: string
  findingId?: string | null
  testRunId?: string | null
  kind: TipoEvidencia
  content: string
  sha256: string
}): Promise<string> {
  const id = randomUUID()
  await pool.query(
    `INSERT INTO evidence
       (id, "scanId", "findingId", "testRunId", kind, content, sha256, "createdAt")
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::"EvidenceKind", $6, $7, NOW())`,
    [
      id,
      input.scanId,
      input.findingId ?? null,
      input.testRunId ?? null,
      input.kind,
      input.content,
      input.sha256,
    ]
  )
  return id
}

export async function inserirCoverage(input: {
  scanId: string
  assetId?: string | null
  technique: string
  result: string
  reason?: string | null
}): Promise<void> {
  await pool.query(
    `INSERT INTO coverage
       (id, "scanId", "assetId", technique, result, reason, "createdAt")
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, NOW())`,
    [
      randomUUID(),
      input.scanId,
      input.assetId ?? null,
      input.technique.slice(0, 80),
      input.result.slice(0, 20),
      input.reason ?? null,
    ]
  )
}
