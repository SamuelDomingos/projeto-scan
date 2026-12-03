import type { FindingInput } from "../../db"
import { gravarFinding } from "../../ai-steps"
import { registrarEvidence } from "../../graph"
import type { Contexto } from "../contexto"

/** Grava achado de infraestrutura com a saída da ferramenta como prova. */
export async function achadoInfra(
  ctx: Contexto,
  finding: FindingInput,
  evidencia: string
): Promise<void> {
  const findingId = await gravarFinding(ctx, {
    ...finding,
    evidence: finding.evidence ?? evidencia.slice(0, 4_000),
  })
  if (!findingId) return
  await registrarEvidence(ctx.scanId, "COMMAND", evidencia.slice(0, 20_000), findingId)
  ctx.stats.achados += 1
}

/** Hosts (sem porta) que responderam HTTP(S), limitados e dentro do escopo. */
export function hostsVivos(ctx: Contexto, maximo: number): string[] {
  return [...ctx.vivos]
    .map((host) => host.trim().toLowerCase().replace(/\.$/, "").replace(/:\d+$/, ""))
    .filter(Boolean)
    .filter((host, indice, lista) => lista.indexOf(host) === indice)
    .slice(0, maximo)
}
