import { checarCancelamento } from "../../cancel"
import type { Contexto } from "../contexto"
import { etapaDependencias } from "./dependencias"
import { etapaHistorico } from "./historico"
import { etapaRetire } from "./retire"
import { etapaSegredos } from "./segredos"
import { etapaSemgrep } from "./semgrep"

export { etapaHistorico }

/** Análise estática dos bundles e manifestos já descobertos pelo crawl. */
export async function etapaAnaliseEstatica(ctx: Contexto): Promise<void> {
  await checarCancelamento(ctx.scanId)
  await etapaRetire(ctx)
  await etapaSegredos(ctx)
  await etapaSemgrep(ctx)
  await etapaDependencias(ctx)
}
