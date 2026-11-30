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

// ---------------------------------------------------------------------------
// 8. "Como reproduzir" a partir da saída cru da ferramenta
// ---------------------------------------------------------------------------

export async function reproducaoIa(
  ctx: Contexto,
  ferramenta: string,
  url: string,
  saida: string,
  fallback: string[]
): Promise<string> {
  if (!iaDisponivel()) return montarReproducao(fallback)

  const texto = await pedirIa(
    [
      {
        role: "system",
        content: [
          "Você escreve o passo a passo de reprodução de um achado de segurança",
          "para um alvo já autorizado. Use a saída da ferramenta como prova.",
          "Sem payload destrutivo, sem alterar dados. Responda SOMENTE JSON:",
          '{"passos":["passo curto em português"]}', // 3 a 6 passos, cada um <= 200 chars.
        ].join(" "),
      },
      {
        role: "user",
        content: JSON.stringify({
          ferramenta,
          url,
          saida: saida.slice(0, 1_500),
          passosSugeridos: fallback,
        }),
      },
    ],
    { maxTokens: 500 }
  )

  const bruto = extrairJson<{ passos?: unknown[] }>(texto)
  const passos = Array.isArray(bruto?.passos)
    ? bruto.passos
        .filter((passo): passo is string => typeof passo === "string" && passo.trim().length > 0)
        .slice(0, 6)
        .map((passo) => passo.slice(0, 200))
    : []

  if (passos.length === 0) return montarReproducao(fallback)
  return montarReproducao(passos)
}

/** Fala se a IA está ligada — usado pelo feed para o usuário saber o que roda. */
