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
// 3. Hipóteses autorais
// ---------------------------------------------------------------------------

export type HipotesesIa = {
  hipoteses?: { technique?: unknown; rationale?: unknown; signal?: unknown }[]
}

export async function hipotesesIa(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  if (!iaDisponivel()) {
    await registrarCoverage(scanId, "ai-hypotheses", "skipped", "IA não configurada no worker.")
    return
  }

  await checarCancelamento(scanId)

  const texto = await pedirIa([
    {
      role: "system",
      content: [
        "Você escreve hipóteses de ataque para um scanner autorizado, a partir das",
        "tecnologias detectadas. Cada hipótese diz o que testar e qual sinal de texto",
        "num achado confirmaria (signal: 2-4 palavras separadas por vírgula, minúsculas).",
        "Máximo 5 hipóteses, só técnicas plausíveis para as tecnologias listadas.",
        "Responda SOMENTE JSON:",
        '{"hipoteses":[{"technique":"<=80 chars","rationale":"<=300 chars","signal":"palavra, palavras"}]}',
      ].join(" "),
    },
    {
      role: "user",
      content: JSON.stringify({
        alvo: ctx.alvo,
        tecnologias: [...ctx.tecnologias].slice(0, 20),
        urls: [...ctx.urls].slice(0, 20),
        portas: ctx.portas.slice(0, 10).map((p) => `${p.host}:${p.porta}`),
        memoriaDoAlvo: resumoMemoria(ctx.memoriaAlvo),
      }),
    },
  ])

  const bruto = extrairJson<HipotesesIa>(texto)
  const lista = bruto?.hipoteses
  if (!Array.isArray(lista) || lista.length === 0) {
    await registrarCoverage(scanId, "ai-hypotheses", "clean", "IA não devolveu hipóteses.")
    return
  }

  let criadas = 0
  for (const item of lista.slice(0, 5)) {
    const technique = limitarTexto(item?.technique, 80).trim()
    const rationale = limitarTexto(item?.rationale, 400).trim()
    const signal = limitarTexto(item?.signal, 200).trim().toLowerCase()
    if (!technique || !rationale || !signal) continue

    try {
      const id = await criarHipotese(scanId, {
        technique,
        rationale,
        status: "PENDING",
        confidence: 50,
      })
      ctx.sinaisHipotese.push({ id, signal })
      criadas += 1
    } catch {
      // Hipótese repetida/inválida: segue para a próxima.
    }
  }

  await registrarCoverage(
    scanId,
    "ai-hypotheses",
    "tested",
    `${criadas} hipótese(s) criada(s) pela IA; confirmadas no fim do scan contra achados reais.`
  )
}

/** 3 (fim): hipótese só vira CONFIRMED se um achado real bate no sinal. */
export async function reconciliarHipoteses(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  if (ctx.sinaisHipotese.length === 0) return

  const findings = await listarFindings(scanId)
  const texto = findings
    .map((f) => `${f.title} ${f.description ?? ""} ${f.evidence ?? ""}`.toLowerCase())
    .join("\n")

  let confirmadas = 0
  for (const hipotese of ctx.sinaisHipotese) {
    const sinais = hipotese.signal
      .split(/[,|;]/)
      .map((sinal) => sinal.trim())
      .filter((sinal) => sinal.length >= 4)
    const bateu = sinais.some((sinal) => texto.includes(sinal))

    try {
      await atualizarHipotese(hipotese.id, bateu ? "CONFIRMED" : "SKIPPED")
      if (bateu) confirmadas += 1
    } catch {
      // Status pode já ter sido atualizado por outra etapa.
    }
  }

  await registrarCoverage(
    scanId,
    "ai-hypotheses-reconcile",
    "tested",
    `${confirmadas}/${ctx.sinaisHipotese.length} hipótese(s) da IA confirmada(s) por achados.`
  )
}

