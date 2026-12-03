import { checarCancelamento } from "../../cancel"
import type { Contexto } from "../contexto"
import { etapaArjun } from "./arjun"
import { etapaFerox } from "./ferox"
import { etapaNikto } from "./nikto"
import { etapaWpscan } from "./wpscan"
import { etapaZap } from "./zap"

/** Descoberta profunda: feroxbuster e arjun, antes dos checks para alimentá-los. */
export async function etapaDescobertaProfunda(ctx: Contexto): Promise<void> {
  await checarCancelamento(ctx.scanId)
  await etapaFerox(ctx)
  await etapaArjun(ctx)
}

/** Scanners web completos (nikto, wpscan, zap), depois dos checks próprios. */
export async function etapaScannersWeb(ctx: Contexto): Promise<void> {
  await checarCancelamento(ctx.scanId)
  await etapaNikto(ctx)
  await etapaWpscan(ctx)
  await etapaZap(ctx)
}
