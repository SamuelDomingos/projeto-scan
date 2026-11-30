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
import { tecnicasPendentes } from "../tecnicas"
import { resumoMemoria } from "./memoria"

// ---------------------------------------------------------------------------
// 1 + 7. Planejador: onde perseguir e quanto gastar
// ---------------------------------------------------------------------------

export type PlanoIa = {
  foco?: string
  prioridades?: unknown
  ignorarHosts?: unknown
  alocacao?: string
  maxAlvosDast?: unknown
}

export async function planejarAposRecon(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!iaDisponivel()) {
    await registrarCoverage(scanId, "ai-plan", "skipped", "IA não configurada no worker.")
    return
  }

  await checarCancelamento(scanId)

  const achados = await listarFindings(scanId)
  const contexto = {
    alvo: ctx.alvo,
    intensidade: ctx.scan.intensity,
    scanType: ctx.scanType,
    hostsVivos: [...ctx.vivos].slice(0, 15),
    tecnologias: [...ctx.tecnologias].slice(0, 15),
    urlsComParametro: [...ctx.urlsComParametros].slice(0, 25),
    achados: achados
      .slice(0, 15)
      .map((f) => `${f.severity} ${f.title} [${f.tool}] ${f.url ?? ""}`),
    cobertura: await lerCobertura(scanId),
    tecnicasPendentes: await tecnicasPendentes(ctx),
    memoriaDoAlvo: resumoMemoria(ctx.memoriaAlvo),
  }

  const texto = await pedirIa([
    {
      role: "system",
      content: [
        "Você é o planejador de um pentest automatizado e autorizado.",
        "Decida onde perseguir com o tempo restante. O executor só sabe: priorizar",
        "URLs (DAST), ignorar hosts e limitar quantos alvos DAST por rodada.",
        "Não peça ferramentas novas nem ações fora do escopo do alvo.",
        "Responda SOMENTE JSON:",
        '{"foco":"","prioridades":["url exata da lista"],"ignorarHosts":["host"],"alocacao":"","maxAlvosDast":3}',
        "prioridades deve conter somente URLs presentes em urlsComParametro.",
        "tecnicasPendentes lista classes de vulnerabilidade ainda não",
        "testadas nesta rodada; cite em alocacao quais merecem prioridade.",
        "maxAlvosDast inteiro entre 1 e 5. foco e alocacao: uma frase curta cada, português.",
      ].join(" "),
    },
    { role: "user", content: JSON.stringify(contexto) },
  ])

  const plano = extrairJson<PlanoIa>(texto)
  if (!plano) {
    await registrarCoverage(scanId, "ai-plan", "clean", "Resposta da IA sem JSON utilizável.")
    return
  }

  const candidatas = Array.isArray(plano.prioridades) ? plano.prioridades : []
  ctx.urlDast = candidatas
    .filter((url): url is string => typeof url === "string")
    .filter((url) => ctx.urlsComParametros.has(url) && urlEmEscopo(url, ctx))
    .slice(0, 10)

  const ignorar = Array.isArray(plano.ignorarHosts) ? plano.ignorarHosts : []
  ctx.hostsIgnorados = new Set(
    ignorar
      .filter((host): host is string => typeof host === "string")
      .map((host) => host.toLowerCase())
      .filter((host) => ctx.vivos.has(host))
      .slice(0, 5)
  )

  const maximo = Number(plano.maxAlvosDast)
  if (Number.isFinite(maximo) && maximo >= 1) {
    ctx.maxAlvosDast = Math.max(3, Math.min(5, Math.round(maximo)))
  }

  const foco = limitarTexto(plano.foco, 300)
  const alocacao = limitarTexto(plano.alocacao, 300)

  await registrarCoverage(
    scanId,
    "ai-plan",
    "tested",
    `${ctx.urlDast.length} URL(s) priorizada(s), ${ctx.hostsIgnorados.size} host(s) ignorado(s), até ${ctx.maxAlvosDast} alvo(s) DAST.`
  )
  await emitirEvento(scanId, {
    type: "step.info",
    step: "ai-plan",
    message: `Plano da IA: ${foco || "perseguir endpoints com parâmetro"}${alocacao ? ` — ${alocacao}` : ""}`,
    metadata: {
      prioridades: ctx.urlDast.length,
      ignorarHosts: [...ctx.hostsIgnorados],
      maxAlvosDast: ctx.maxAlvosDast,
      model: "planner",
    },
  })
}

