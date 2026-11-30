/**
 * Matriz de técnicas: o que "todas as vulnerabilidades" significa de fato.
 *
 * Cada linha é uma classe testável, com o artefato que ela exige (URL com
 * parâmetro, formulário POST, cookie, JS…), o gate de autorização e a
 * ferramenta que a executa. No fim do scan a matriz é cruzada com a cobertura
 * real para dizer: testado, limpo ou pulado — e por quê.
 *
 * A matriz não executa nada: ela descreve o universo e mede o que foi feito.
 * Quem executa continua sendo o pipeline/allowlist.
 */
import { emitirEvento } from "../events"
import { registrarCoverage } from "../graph"
import type { Contexto } from "../pipeline"
import { avaliarMatriz } from "./matriz"

export { TECNICAS } from "./catalogo"
export type { Artefato, LinhaMatriz, StatusTecnica, Tecnica } from "./tipos"
export { avaliarMatriz, tecnicasPendentes } from "./matriz"

/** Grava a matriz como cobertura e publica o resumo no feed. */
export async function etapaMatriz(ctx: Contexto): Promise<void> {
  const linhas = await avaliarMatriz(ctx)

  for (const linha of linhas) {
    await registrarCoverage(
      ctx.scanId,
      `matriz/${linha.id}`,
      linha.status,
      `${linha.nome} (${linha.classe}${linha.cwe ? `, ${linha.cwe}` : ""}): ${linha.motivo || "sem detalhe"}`.slice(
        0,
        250
      )
    )
  }

  const testadas = linhas.filter((linha) => linha.status === "tested").length
  const limpas = linhas.filter((linha) => linha.status === "clean").length
  const puladas = linhas.filter((linha) => linha.status === "skipped").length

  await emitirEvento(ctx.scanId, {
    type: "step.completed",
    step: "matriz",
    message: `Matriz de técnicas: ${testadas} testada(s), ${limpas} limpa(s), ${puladas} pulada(s). Motivos na cobertura.`,
    metadata: {
      testadas,
      limpas,
      puladas,
      tecnicas: linhas.map((linha) => `${linha.id}:${linha.status}`),
    },
  })
}
