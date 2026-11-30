import { createHash } from "node:crypto"

import {
  atualizarStatusHipotese as dbAtualizarStatusHipotese,
  inserirCoverage,
  inserirEvidencia,
  inserirFinding,
  inserirHipotese,
  inserirLinkAchados,
  inserirObservacao,
  listarAtivos as dbListarAtivos,
  listarFindings as dbListarFindings,
  upsertAsset as dbUpsertAsset,
  type FindingInput,
  type FindingResumo,
  type StatusHipotese,
  type TipoAtivo,
  type TipoEvidencia,
} from "./db"

export type {
  AtivoRow,
  FindingResumo,
  StatusHipotese,
  TipoAtivo,
  TipoEvidencia,
} from "./db"

/**
 * Camada de grafo do scan: cada função recebe dados já normalizados pelo
 * pipeline e grava um nó/aresta. Nada aqui executa ferramenta de rede.
 */

export async function upsertAsset(
  scanId: string,
  type: TipoAtivo,
  value: string,
  parentId: string | null = null,
  metadata?: unknown
): Promise<string> {
  return dbUpsertAsset(scanId, type, value, parentId, metadata)
}

export async function registrarObservacao(
  scanId: string,
  assetId: string | null,
  tool: string,
  summary: string,
  data?: unknown
): Promise<string> {
  return inserirObservacao({ scanId, assetId, tool, summary, data })
}

export async function criarHipotese(
  scanId: string,
  input: {
    technique: string
    rationale: string
    assetId?: string | null
    confidence?: number | null
    status?: StatusHipotese
  }
): Promise<string> {
  return inserirHipotese({ scanId, ...input })
}

export async function atualizarHipotese(
  hypothesisId: string,
  status: StatusHipotese
): Promise<void> {
  return dbAtualizarStatusHipotese(hypothesisId, status)
}

export async function registrarCoverage(
  scanId: string,
  technique: string,
  result: string,
  reason?: string | null,
  assetId?: string | null
): Promise<void> {
  await inserirCoverage({ scanId, technique, result, reason, assetId })
}

export async function registrarFinding(
  scanId: string,
  finding: FindingInput
): Promise<string> {
  // Defesa extra: reprodução longa não pode estourar largura/tamanho do banco.
  return inserirFinding(scanId, {
    ...finding,
    reproduction:
      finding.reproduction === undefined || finding.reproduction === null
        ? finding.reproduction
        : finding.reproduction.slice(0, 2_000),
  })
}

/**
 * Prova reproduzível: o sha256 é calculado sobre o conteúdo exato gravado,
 * então a mesma evidência pode ser verificada depois pelo relatório.
 */
export async function registrarEvidence(
  scanId: string,
  kind: TipoEvidencia,
  content: string,
  findingId?: string | null,
  testRunId?: string | null
): Promise<string> {
  const texto = content.slice(0, 200_000)
  const sha256 = createHash("sha256").update(texto, "utf8").digest("hex")
  return inserirEvidencia({ scanId, kind, content: texto, sha256, findingId, testRunId })
}

export async function criarLinkAchados(
  scanId: string,
  fromFindingId: string,
  toFindingId: string,
  relation: string,
  rationale?: string | null
): Promise<void> {
  await inserirLinkAchados({ scanId, fromFindingId, toFindingId, relation, rationale })
}

export async function listarAtivos(
  scanId: string,
  tipo?: TipoAtivo
): Promise<Awaited<ReturnType<typeof dbListarAtivos>>> {
  return dbListarAtivos(scanId, tipo)
}

export async function listarFindings(scanId: string): Promise<FindingResumo[]> {
  return dbListarFindings(scanId)
}
