import { extrairJson, iaDisponivel, pedirIa } from "../ai"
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
// 5. Cadeias entre achados (propostas pela IA, validadas contra o banco)
// ---------------------------------------------------------------------------

export type CadeiasIa = {
  cadeias?: { a?: unknown; b?: unknown; justificativa?: unknown }[]
}

export async function cadeiasIa(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  if (!iaDisponivel()) {
    await registrarCoverage(scanId, "ai-chains", "skipped", "IA não configurada no worker.")
    return
  }

  await checarCancelamento(scanId)

  const findings = (await listarFindings(scanId)).filter(
    (f) => f.severity !== "INFO" && f.tool !== "ia-correlator"
  )
  if (findings.length < 2) {
    await registrarCoverage(scanId, "ai-chains", "clean", "Menos de 2 achados para encadear.")
    return
  }

  const texto = await pedirIa([
    {
      role: "system",
      content: [
        "Você encadeia achados de um pentest autorizado: um achado habilita outro",
        "(ex.: segredo exposto → credencial válida, CORS permissivo + cookie de sessão,",
        "XSS + cookie sem HttpOnly, banco exposto + credencial padrão).",
        "Nunca encadeie duas injeções diferentes, nem cookie/headers com SQLi: isso não",
        "é cadeia, é ruído. Só proponha pares cujo segundo elo fica mais explorável pelo",
        "primeiro. Máximo 3 cadeias; se nada for plausível, devolva lista vazia.",
        "Responda SOMENTE JSON:",
        '{"cadeias":[{"a":"id exato","b":"id exato","justificativa":"<=300 chars"}]}',
      ].join(" "),
    },
    {
      role: "user",
      content: JSON.stringify({
        achados: findings.slice(0, 25).map((f) => ({
          id: f.id,
          titulo: f.title,
          ferramenta: f.tool,
          severidade: f.severity,
          url: f.url,
        })),
        memoriaDoAlvo: resumoMemoria(ctx.memoriaAlvo),
      }),
    },
  ])

  const bruto = extrairJson<CadeiasIa>(texto)
  const cadeias = Array.isArray(bruto?.cadeias) ? bruto.cadeias : []
  if (cadeias.length === 0) {
    await registrarCoverage(scanId, "ai-chains", "clean", "IA não propôs cadeias plausíveis.")
    return
  }

  const porId = new Map(findings.map((f) => [f.id, f]))
  let criadas = 0

  for (const item of cadeias.slice(0, LIMITE_CADEIAS_IA)) {
    const a = porId.get(String(item?.a ?? ""))
    const b = porId.get(String(item?.b ?? ""))
    if (!a || !b || a.id === b.id || a.tool === b.tool) continue

    const justificativa = limitarTexto(item?.justificativa, 300).trim()
    if (!justificativa) continue

    try {
      await criarLinkAchados(scanId, a.id, b.id, "ia-habilita", justificativa)
    } catch {
      // Aresta já existe (regra fixa ou proposta anterior): pula.
      continue
    }

    const titulo = `Cadeia (IA): ${a.title} → ${b.title}`.slice(0, 255)
    const findingId = await registrarFinding(scanId, {
      title: titulo,
      severity: "HIGH",
      tool: "ia-correlator",
      cwe: null,
      url: b.url ?? a.url ?? null,
      asset: b.asset ?? a.asset ?? null,
      description: `${justificativa}

Elo A: ${a.title} (${a.url ?? a.asset ?? "sem URL"}).
Elo B: ${b.title} (${b.url ?? b.asset ?? "sem URL"}).
Cadeia proposta pela IA a partir de achados existentes; valide os dois elos antes de tratar como explorável.`,
      evidence: `${a.title} [${a.tool}] → ${b.title} [${b.tool}]`,
      reproduction: montarReproducao([
        `Confirme o elo A: ${a.title}${a.url ? ` — ${a.url}` : ""}.`,
        `Confirme o elo B: ${b.title}${b.url ? ` — ${b.url}` : ""}.`,
        `Encadeie os dois conforme a justificativa: ${justificativa}`,
        "Use somente o mínimo necessário para provar o impacto; não altere dados do alvo.",
      ]),
      remediation:
        "Corrija cada elo da cadeia e valide que a combinação não permite escalonamento.",
      raw: { origem: "ia", from: a.id, to: b.id },
    })

    await registrarObservacao(
      scanId,
      findingId,
      "ia-correlator",
      `Cadeia proposta pela IA: ${a.title} → ${b.title}`,
      { from: a.id, to: b.id, justificativa }
    )

    criadas += 1
    await emitirEvento(scanId, {
      type: "step.completed",
      step: "correlator",
      message: `Cadeia proposta pela IA: ${titulo}.`,
      severity: "warn",
      metadata: { origem: "ia", from: a.id, to: b.id },
    })
  }

  ctx.stats.achados += criadas
  await registrarCoverage(
    scanId,
    "ai-chains",
    criadas > 0 ? "tested" : "clean",
    `${criadas} cadeia(s) proposta(s) pela IA entre achados existentes.`
  )
}

