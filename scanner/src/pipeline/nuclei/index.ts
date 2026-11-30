import { checarCancelamento } from "../../cancel"
import { emitirEvento } from "../../events"
import { registrarCoverage } from "../../graph"
import type { Contexto } from "../contexto"
import { salvarStats } from "../util"
import { prepararAlvos } from "./alvos"
import { executarPassadas } from "./execucao"
import { montarPassadas } from "./passadas"

export { mapearTagsNuclei } from "./passadas"
export type { Passada } from "./passadas"
export { converterNuclei } from "./resultado"
export type { NucleiResultado } from "./resultado"

/**
 * nuclei: vulnerabilidades conhecidas em passadas por template/severidade.
 * Gate de ferramenta em `prepararAlvos`; política de DoS fica nos args.
 */
export async function etapaNuclei(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)

  const urls = await prepararAlvos(ctx)
  if (!urls) return

  const passadas = montarPassadas(ctx)

  await emitirEvento(scanId, {
    type: "step.started",
    step: "nuclei",
    message: `Testando ${urls.length} URL(s) em ${passadas.length} passada(s): ${passadas
      .map((item) => item.rotulo)
      .join(", ")} (templates dos/intrusive excluídos por política)…`,
  })
  await salvarStats(ctx, 5)

  const { encontrados, lotesOk, lotesComProblema, lotesTotal, semTemplates } =
    await executarPassadas(ctx, urls, passadas)

  if (semTemplates) {
    await registrarCoverage(
      scanId,
      "nuclei",
      "skipped",
      "Imagem do worker sem templates do nuclei (rode `nuclei -update-templates` no build)."
    )
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "nuclei",
      message:
        "nuclei sem templates na imagem: passadas não executadas (build precisa de `nuclei -update-templates`).",
      severity: "warn",
    })
    return
  }

  ctx.stats.achados += encontrados
  await registrarCoverage(
    scanId,
    "nuclei",
    "tested",
    `${encontrados} achado(s) em ${urls.length} URL(s), ${lotesTotal} lote(s): ${lotesOk} ok, ${lotesComProblema} com timeout (parciais preservados).`,
    null
  )

  await emitirEvento(scanId, {
    type: "step.completed",
    step: "nuclei",
    message: `${encontrados} achado(s) de vulnerabilidade em ${lotesTotal} lote(s).`,
  })
  await salvarStats(ctx, 5)
}
