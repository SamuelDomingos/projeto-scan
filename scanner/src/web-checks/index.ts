import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage } from "../graph"
import { urlEmEscopo } from "../guard"
import { requisitar } from "../http"
import type { Contexto } from "../pipeline"
import { checkAtivo } from "./ativos"
import { MAX_REQ_PASSIVAS, TIME_CHECK, type Buscar, criarOrcamento } from "./comum"
import {
  checkCors,
  checkCookies,
  checkDirectoryListing,
  checkGraphql,
  checkHeaders,
  checkMetodos,
  checkSourceMaps,
} from "./passivos"

async function escolherHome(ctx: Contexto): Promise<string | null> {
  const vivos = new Set(
    [...ctx.vivos].map((host) => host.trim().toLowerCase().replace(/\.$/, ""))
  )

  const candidatas = [...ctx.urls]
    .filter((url) => urlEmEscopo(url, ctx) && /^https?:\/\//i.test(url))
    .sort((a, b) => {
      try {
        const hostA = new URL(a).hostname.toLowerCase()
        const hostB = new URL(b).hostname.toLowerCase()
        // Host que respondeu no httpx vem primeiro.
        const vivoA = vivos.has(hostA) ? 0 : 1
        const vivoB = vivos.has(hostB) ? 0 : 1
        if (vivoA !== vivoB) return vivoA - vivoB

        return new URL(a).pathname.length - new URL(b).pathname.length
      } catch {
        return 0
      }
    })

  if (candidatas[0]) return candidatas[0]

  const primeiroVivo = [...vivos][0]
  if (primeiroVivo) {
    const urls = [`https://${primeiroVivo}`, `http://${primeiroVivo}`]
    const encontrada = urls.find((url) => urlEmEscopo(url, ctx))
    if (encontrada) return encontrada
  }

  const fallback = `https://${ctx.alvo}`
  return urlEmEscopo(fallback, ctx) ? fallback : null
}

/**
 * Checagens web não destrutivas. Valem para light/standard/aggressive, só
 * egress direct e só URLs em escopo. As ativas exigem aggressive +
 * authorizationExploit (gate interno).
 */
export async function etapaChecks(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)

  if (ctx.scanType === "active") {
    await registrarCoverage(scanId, "checks", "skipped", "scanType=active: checks pulados")
    return
  }

  if (ctx.egress !== "direct") {
    await registrarCoverage(
      scanId,
      "checks",
      "skipped",
      "egress não direct: fetch das checagens não passa por SOCKS"
    )
    await emitirEvento(scanId, {
      type: "step.info",
      step: "checks",
      message: "Checks web pulados: egress indireto sem suporte a proxy no fetch.",
      severity: "warn",
    })
    return
  }

  const home = await escolherHome(ctx)

  if (!home) {
    await registrarCoverage(scanId, "checks", "skipped", "Nenhuma URL em escopo para checar")
    return
  }

  await emitirEvento(scanId, {
    type: "step.started",
    step: "checks",
    message: `Checagens web não destrutivas em ${home}…`,
  })

  const orcamento = criarOrcamento(MAX_REQ_PASSIVAS)
  const buscar: Buscar = async (url, opcoes) => {
    if (!urlEmEscopo(url, ctx)) return null
    if (!orcamento.consumir()) return null
    await checarCancelamento(scanId)
    return requisitar(url, {
      timeoutMs: TIME_CHECK,
      validarUrl: (destino) => urlEmEscopo(destino, ctx),
      ...(opcoes ?? {}),
    })
  }

  const homeResp = await buscar(home, { seguirRedirect: true })
  await checkHeaders(ctx, home, homeResp)
  await checkCookies(ctx, home, homeResp)
  await checkCors(ctx, home, buscar)
  await checkMetodos(ctx, home, buscar)
  await checkSourceMaps(ctx, buscar)
  await checkGraphql(ctx, home, buscar)
  await checkDirectoryListing(ctx, home, buscar)

  await checkAtivo(ctx, home)

  await emitirEvento(scanId, {
    type: "step.completed",
    step: "checks",
    message: `Checagens web concluídas para ${ctx.alvo}.`,
  })
}
