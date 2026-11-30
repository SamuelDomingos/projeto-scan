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
// 6. Fecho de lacunas: o que fazer a partir do que foi pulado
// ---------------------------------------------------------------------------

export async function fechoCobertura(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  if (!iaDisponivel()) {
    await registrarCoverage(scanId, "ai-gaps", "skipped", "IA não configurada no worker.")
    return
  }

  await checarCancelamento(scanId)

  const cobertura = await lerCobertura(scanId)
  const lacunas = cobertura.filter(
    (item) => item.includes(":skipped") || item.includes(":clean")
  )
  if (lacunas.length === 0) {
    await registrarCoverage(scanId, "ai-gaps", "clean", "Sem lacunas de cobertura registradas.")
    return
  }

  const porClasse: Record<string, number> = {}
  for (const item of lacunas) {
    const classe = item.split(":")[0] || "desconhecida"
    porClasse[classe] = (porClasse[classe] ?? 0) + 1
  }
  const rankingClasses = Object.entries(porClasse).sort((a, b) => b[1] - a[1]).map(([classe, total]) => `${classe}:${total}`)

  const texto = await pedirIa([
    {
      role: "system",
      content: [
        "Você lê a cobertura de um scan autorizado (o que foi pulado e por quê) e",
        "aponta o próximo passo mais útil para um humano ou para a próxima rodada.",
        "Use classesSubcobertas para priorizar a classe com mais lacunas.",
        "A linha 'login:tested' significa que o motor JÁ estava autenticado;",
        "nesse caso não sugira 'configurar autenticação'. Verifique se as lacunas",
        "listadas são de fato bloqueio de sessão.",
        "Uma frase, português, prática e específica para este alvo. Sem JSON.",
      ].join(" "),
    },
    {
      role: "user",
      content: JSON.stringify({
        alvo: ctx.alvo,
        achados: ctx.stats.achados,
        cobertura: lacunas.slice(0, 25),
        classesSubcobertas: rankingClasses,
        memoriaDoAlvo: resumoMemoria(ctx.memoriaAlvo),
      }),
    },
  ])

  const passo = texto?.trim()
  if (!passo) {
    await registrarCoverage(scanId, "ai-gaps", "clean", "IA sem sugestão utilizável.")
    return
  }

  await registrarCoverage(
    scanId,
    "ai-gaps",
    "tested",
    `Próximo passo sugerido: ${passo}`.slice(0, 250)
  )
  await emitirEvento(scanId, {
    type: "step.info",
    step: "ai-gaps",
    message: `Próximo passo segundo a IA: ${passo.slice(0, 400)}`,
    metadata: { lacunas: lacunas.length },
  })
}

