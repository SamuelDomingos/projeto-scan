import { checarCancelamento } from "../../cancel"
import { emitirEvento } from "../../events"
import { registrarCoverage } from "../../graph"
import { urlEmEscopo } from "../../guard"
import { requisitar } from "../../http"
import type { Contexto } from "../../pipeline"
import {
  MAX_REQ_ATIVAS,
  TIME_CHECK,
  criarOrcamento,
  intensidade,
  type Buscar,
} from "../comum"
import { checkCrlf } from "./crlf"
import { checkHostHeader } from "./host-header"
import { checkLfi } from "./lfi"
import { checkNosqli } from "./nosqli"
import { checkOpenRedirect } from "./redirect"
import { checkSsti } from "./ssti"
import { checkXxe } from "./xxe"

/**
 * Gate das checagens ativas: exige intensity=aggressive, authorizationExploit
 * e autorização confirmada. Sem isso, registra cobertura como pulado.
 */
export async function checkAtivo(ctx: Contexto, home: string): Promise<void> {
  const { scanId } = ctx
  const ativo =
    intensidade(ctx) === "aggressive" &&
    ctx.scan.authorizationExploit &&
    ctx.scan.authorizationConfirmed

  await registrarCoverage(
    scanId,
    "idor",
    "skipped",
    "requer contas de teste (duas contas autorizadas)"
  )
  await registrarCoverage(
    scanId,
    "mass-assignment",
    "skipped",
    "requer modelo do app (campos privilegiados conhecidos)"
  )

  if (!ativo) {
    await registrarCoverage(
      scanId,
      "active-checks",
      "skipped",
      "exige intensity=aggressive + authorizationExploit + autorização confirmada"
    )
    return
  }

  await emitirEvento(scanId, {
    type: "step.info",
    step: "checks",
    message: "Checagens ativas leves autorizadas (redirect, host header, SSTI, LFI, CRLF, NoSQLi, XXE).",
    severity: "warn",
  })

  const orcamento = criarOrcamento(MAX_REQ_ATIVAS)
  const buscar: Buscar = async (url, opcoes) => {
    if (!urlEmEscopo(url, ctx)) return null
    if (!orcamento.consumir()) return null
    await checarCancelamento(scanId)

    // Sessão autenticada só vale para o host que logou (evita vazar cookie).
    const cabecalhos: Record<string, string> = { ...(opcoes?.headers ?? {}) }
    if (ctx.cookie && ctx.cookieHost) {
      try {
        if (new URL(url).hostname.toLowerCase() === ctx.cookieHost) {
          cabecalhos.cookie = ctx.cookie
        }
      } catch {
        // URL inválida: segue sem cookie.
      }
    }

    return requisitar(url, {
      timeoutMs: TIME_CHECK,
      validarUrl: (destino) => urlEmEscopo(destino, ctx),
      seguirRedirect: true,
      ...(opcoes ?? {}),
      headers: cabecalhos,
    })
  }

  await checkOpenRedirect(ctx, buscar)
  await checkHostHeader(ctx, home, buscar)
  await checkSsti(ctx, buscar)
  await checkLfi(ctx, buscar)
  await checkCrlf(ctx, buscar)
  await checkNosqli(ctx, buscar)
  await checkXxe(ctx, buscar)
}
