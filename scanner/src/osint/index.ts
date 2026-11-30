import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage } from "../graph"
import type { Contexto } from "../pipeline"
import { consultarCrtSh } from "./crt-sh"
import { verificarGithub } from "./github"
import { verificarBucketsS3 } from "./s3"
import { checarSecurityTxt } from "./security-txt"

/**
 * OSINT passivo: crt.sh, security.txt, buckets S3 derivados e GitHub.
 * Nunca falha o scan: erro externo vira coverage skipped + evento informativo.
 */
export async function etapaOsint(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)

  if (ctx.scanType === "active") {
    await registrarCoverage(scanId, "osint", "skipped", "scanType=active: OSINT pulado")
    return
  }

  if (ctx.egress !== "direct") {
    await registrarCoverage(
      scanId,
      "osint",
      "skipped",
      "egress não direct: requisições de OSINT usam fetch sem suporte a SOCKS"
    )
    await emitirEvento(scanId, {
      type: "step.info",
      step: "osint",
      message: "OSINT pulado: egress indireto sem suporte a proxy no fetch.",
      severity: "warn",
    })
    return
  }

  await emitirEvento(scanId, {
    type: "step.started",
    step: "osint",
    message: `OSINT passivo de ${ctx.alvo}…`,
  })

  await consultarCrtSh(ctx)
  await checarSecurityTxt(ctx)
  await verificarBucketsS3(ctx)
  await verificarGithub(ctx)

  await emitirEvento(scanId, {
    type: "step.completed",
    step: "osint",
    message: `OSINT concluído para ${ctx.alvo}.`,
  })
}
