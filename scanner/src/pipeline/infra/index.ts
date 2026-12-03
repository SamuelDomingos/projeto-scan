import { checarCancelamento } from "../../cancel"
import { emitirEvento } from "../../events"
import { registrarCoverage } from "../../graph"
import type { Contexto } from "../contexto"
import { auditarDns } from "./dns"
import { auditarTls } from "./tls"
import { detectarWaf } from "./waf"

/**
 * Infraestrutura passiva/leve: WAF/CDN, TLS e DNS/e-mail. Roda depois do
 * fingerprint (precisa dos hosts vivos). Nada aqui explora; só observa.
 */
export async function etapaInfra(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)

  if (ctx.scanType === "active") {
    for (const tecnica of ["waf", "tls", "email-auth", "dns-zone-transfer"]) {
      await registrarCoverage(scanId, tecnica, "skipped", "scanType=active: auditoria de infra pulada")
    }
    return
  }

  await emitirEvento(scanId, {
    type: "step.started",
    step: "infra",
    message: `WAF, TLS e DNS/e-mail de ${ctx.alvo}…`,
  })

  await detectarWaf(ctx)
  await auditarTls(ctx)
  await auditarDns(ctx)

  await emitirEvento(scanId, {
    type: "step.completed",
    step: "infra",
    message: `Auditoria de infraestrutura concluída para ${ctx.alvo}.`,
  })
}
