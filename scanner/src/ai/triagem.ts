import { extrairJson, iaDisponivel, pedirIa } from "../ai"
import { config } from "../config"
import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import {
  atualizarHipotese,
  criarHipotese,
  criarLinkAchados,
  listarFindings,
  registrarCoverage,
  registrarFinding,
  registrarObservacao,
} from "../graph"
import { urlEmEscopo } from "../guard"
import { montarReproducao } from "../repro"
import type { Contexto } from "../pipeline"
import type { FindingInput } from "../db"
import {
  FERRAMENTAS_FORA_DA_TRIAGEM,
  LIMITE_CADEIAS_IA,
  LIMITE_TRIAGENS,
  SISTEMA_REVISOR,
  lerCobertura,
  limitarTexto,
} from "./comum"
import { resumoMemoria } from "./memoria"

// ---------------------------------------------------------------------------
// 2. Triagem de falso positivo antes de gravar achado
// ---------------------------------------------------------------------------

/**
 * Grava o achado passando antes pela triagem da IA.
 *
 * Padrão: a IA é CONSULTIVA — avalia, explica e registra, mas o achado é
 * mantido (dois scans do mesmo alvo precisam mostrar o mesmo conjunto).
 * `AI_TRIAGE_DISCARD=true` liga o descarte como antes, para experimentos.
 */
export async function gravarFinding(
  ctx: Contexto,
  finding: FindingInput
): Promise<string | null> {
  const { scanId } = ctx

  // Anti-duplicata dentro do scan: mesma ferramenta + título normalizado + URL
  // não vira dois registros (ex.: JWT do mesmo bundle em www./sem www).
  const chave = [
    finding.tool,
    finding.title
      .replace(/https?:\/\/[^\s]+/gi, "<url>")
      .replace(/\s+em\s+(?:www\.)?[a-z0-9.-]+/gi, " em <host>")
      .replace(/\b\d+\b/g, "#")
      .toLowerCase()
      .trim(),
    finding.url ?? "",
  ].join("|")

  if (ctx.fingerprints.has(chave)) {
    await registrarObservacao(
      scanId,
      null,
      "dedupe",
      `Achado duplicado ignorado neste scan: ${finding.title}.`,
      { tool: finding.tool, url: finding.url ?? null }
    )
    return null
  }
  ctx.fingerprints.add(chave)

  const triagemValida =
    iaDisponivel() &&
    finding.severity !== "INFO" &&
    Boolean(finding.evidence) &&
    !FERRAMENTAS_FORA_DA_TRIAGEM.has(finding.tool) &&
    ctx.triagens < LIMITE_TRIAGENS

  let revisao: { veredito: string; motivo: string } | null = null

  if (triagemValida) {
    ctx.triagens += 1
    await checarCancelamento(scanId)

    const texto = await pedirIa(
      [
        { role: "system", content: SISTEMA_REVISOR },
        {
          role: "user",
          content: JSON.stringify({
            ferramenta: finding.tool,
            titulo: finding.title,
            severidade: finding.severity,
            url: finding.url ?? null,
            descricao: limitarTexto(finding.description, 600),
            evidencia: limitarTexto(finding.evidence, 1_500),
            memoriaDoAlvo: resumoMemoria(ctx.memoriaAlvo),
          }),
        },
      ],
      { maxTokens: 250 }
    )

    const veredito = extrairJson<{ veredito?: string; motivo?: string }>(texto)
    if (veredito?.veredito) {
      revisao = {
        veredito: veredito.veredito,
        motivo: limitarTexto(veredito.motivo, 300).trim(),
      }
    }

    if (revisao?.veredito === "falso" && config.ai.triagemDescarta) {
      await registrarCoverage(
        scanId,
        "ai-triage",
        "clean",
        `Falso positivo descartado (${finding.tool}): ${revisao.motivo}`.slice(0, 250)
      )
      await emitirEvento(scanId, {
        type: "step.warn",
        step: "ai-triage",
        message: `Triagem da IA descartou "${finding.title}" como falso positivo. ${revisao.motivo}`,
        severity: "warn",
        metadata: { tool: finding.tool, verdict: "falso" },
      })
      return null
    }
  }

  const findingId = await registrarFinding(scanId, finding)

  if (revisao) {
    const provavelFalso = revisao.veredito === "falso"
    await registrarObservacao(
      scanId,
      findingId,
      "ai-triage",
      provavelFalso
        ? `Achado MANTIDO; IA avalia como provável falso positivo: ${revisao.motivo}`
        : `Achado revisado pela IA e mantido (${revisao.veredito}).`,
      { findingId, veredito: revisao.veredito, motivo: revisao.motivo }
    )

    if (provavelFalso) {
      await registrarCoverage(
        scanId,
        "ai-triage",
        "tested",
        `Avaliação consultiva (achado mantido): ${revisao.motivo}`.slice(0, 250)
      )
      await emitirEvento(scanId, {
        type: "step.info",
        step: "ai-triage",
        message: `IA sugere revisar "${finding.title}" (provável falso positivo), mas o achado foi mantido. ${revisao.motivo}`,
        metadata: { tool: finding.tool, verdict: revisao.veredito, discarded: false },
      })
    }
  }

  return findingId
}

