import { emitirEvento } from "../../events"
import {
  criarLinkAchados,
  listarFindings,
  registrarCoverage,
  registrarFinding,
  registrarObservacao,
} from "../../graph"
import { checarCancelamento } from "../../cancel"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../contexto"
import { salvarStats } from "../util"
import { REGRAS_CORRELACAO, combinaTermos } from "./regras"

export async function etapaCorrelacao(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)
  await emitirEvento(scanId, {
    type: "step.started",
    step: "correlator",
    message: "Correlacionando achados em cadeias de exploração…",
  })
  await salvarStats(ctx, 7)

  const findings = await listarFindings(scanId)
  let cadeias = 0

  for (const regra of REGRAS_CORRELACAO) {
    const eloA = findings.find((finding) => combinaTermos(finding, regra.termosA))
    if (!eloA) continue

    const eloB = findings.find(
      (finding) =>
        finding.id !== eloA.id &&
        finding.tool !== eloA.tool &&
        combinaTermos(finding, regra.termosB)
    )
    if (!eloB) continue

    await criarLinkAchados(scanId, eloA.id, eloB.id, regra.relation, regra.rationale)

    const urlB = eloB.url ?? eloA.url ?? null
    const assetB = eloB.asset ?? eloA.asset ?? null
    const titulo = `Cadeia: ${eloA.title} → ${eloB.title}`.slice(0, 255)
    const descricao = `${regra.rationale}

Elo A: ${eloA.title} (${eloA.url ?? eloA.asset ?? "sem URL"}).
Elo B: ${eloB.title} (${eloB.url ?? eloB.asset ?? "sem URL"}).`

    const findingId = await registrarFinding(scanId, {
      title: titulo,
      severity: "CRITICAL",
      tool: "correlator",
      cwe: regra.cwe,
      url: urlB,
      asset: assetB,
      description: descricao,
      evidence: `${eloA.title} [${eloA.tool}] → ${eloB.title} [${eloB.tool}]`,
      reproduction: montarReproducao([
        `Confirme o primeiro elo: ${eloA.title}${eloA.url ? ` — ${eloA.url}` : ""}.`,
        `Confirme o segundo elo: ${eloB.title}${eloB.url ? ` — ${eloB.url}` : ""}.`,
        `Encadeie os dois conforme a regra "${regra.nome}" e valide o impacto: ${regra.rationale}`,
        "Use somente o mínimo necessário para provar o impacto e não altere dados do alvo.",
      ]),
      remediation:
        "Corrija cada elo da cadeia e valide que a combinação não permite escalonamento de acesso.",
      raw: { regra: regra.nome, from: eloA.id, to: eloB.id },
    })

    await registrarObservacao(
      scanId,
      null,
      "correlator",
      `Cadeia ${regra.nome}: ${eloA.title} → ${eloB.title}`,
      { regra: regra.nome, from: eloA.id, to: eloB.id, findingId }
    )

    cadeias += 1

    await emitirEvento(scanId, {
      type: "step.completed",
      step: "correlator",
      message: `Cadeia identificada: ${titulo}.`,
      severity: "error",
      metadata: { regra: regra.nome },
    })
  }

  ctx.stats.achados += cadeias
  await registrarCoverage(
    scanId,
    "correlator",
    "tested",
    `${cadeias} cadeia(s) de exploração identificadas.`,
    null
  )
  await emitirEvento(scanId, {
    type: "step.completed",
    step: "correlator",
    message: `${cadeias} cadeia(s) de exploração identificadas.`,
  })
  await salvarStats(ctx, 7)
}
