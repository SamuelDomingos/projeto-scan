import { randomBytes } from "node:crypto"

import { gravarFinding } from "../ai-steps"
import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage, registrarEvidence } from "../graph"
import { urlEmEscopo } from "../guard"
import { requisitar } from "../http"
import { montarReproducao } from "../repro"
import { executarFerramenta, ferramentaDisponivel } from "../runner"
import type { Contexto } from "../pipeline"
import {
  MARCADOR_NEGADO,
  MARCADOR_TOKEN,
  MAX_ALVOS_DOM,
  MAX_ALVOS_IDOR,
  MAX_FORMULARIOS_CSRF,
  MAX_UPLOADS,
  MAX_ARMAZENADO,
  NOME_OBJETO,
  PARAMETRO_OBJETO,
  SINAL_DE_DADOS,
  TIMEOUT,
  autorizado,
  segredo,
} from "./comum"

// ---------------------------------------------------------------------------
// CSRF
// ---------------------------------------------------------------------------

/** Lê SameSite dos Set-Cookie de uma resposta de página autenticada. */
export function samesiteDosCookies(setCookie: string[]): string | null {
  const valor = setCookie
    .map((item) => /samesite=([^;]+)/i.exec(item)?.[1]?.trim().toLowerCase())
    .find((item) => Boolean(item))
  return valor ?? null
}

export async function checarCsrf(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!ctx.cookie) {
    await registrarCoverage(scanId, "csrf", "skipped", "sem sessão autenticada")
    return
  }
  if (ctx.formulariosPost.length === 0) {
    await registrarCoverage(scanId, "csrf", "skipped", "nenhum formulário POST")
    return
  }

  const pagina = `http://${ctx.cookieHost ?? ctx.alvo}/`
  const resposta = await requisitar(pagina, {
    headers: { cookie: ctx.cookie },
    seguirRedirect: true,
    timeoutMs: TIMEOUT,
  })
  const samesite = resposta ? samesiteDosCookies(resposta.setCookie) : null
  const cookieFraco = samesite === null || samesite === "none"

  let candidatos = 0
  let sinalizados = 0

  for (const form of ctx.formulariosPost.slice(0, MAX_FORMULARIOS_CSRF)) {
    await checarCancelamento(scanId)
    if (!urlEmEscopo(form.action, ctx)) continue

    const temToken = form.campos.some((nome) => MARCADOR_TOKEN.test(nome))
    candidatos += 1
    if (temToken || !cookieFraco) continue

    sinalizados += 1
    const evidencia = [
      `POST ${form.action} sem campo de token (campos: ${form.campos.join(", ") || "vazio"})`,
      `Set-Cookie observado: SameSite=${samesite ?? "ausente"}`,
      "O cookie de sessão é enviado pelo navegador em requisição cross-site.",
    ].join("\n")

    const findingId = await gravarFinding(ctx, {
      title: `Possível CSRF em ${form.action}`,
      severity: "MEDIUM",
      tool: "csrf",
      cwe: "CWE-352",
      url: form.action,
      asset: ctx.alvo,
      description:
        "Formulário POST aceita requisição sem token anti-CSRF e o cookie de sessão não declara SameSite restritivo. Um site terceiro pode disparar a ação em nome da vítima autenticada.",
      evidence: evidencia,
      reproduction: montarReproducao([
        `Autentique-se em ${ctx.cookieHost} em uma conta de teste.`,
        `Crie uma página local com <form action="${form.action}" method="POST"> repetindo os campos do formulário.`,
        "Abra a página local com a sessão ativa e confirme que a ação foi aceita sem token.",
        "Apenas em alvo autorizado; não altere dados de terceiros.",
      ]),
      remediation:
        "Exija token anti-CSRF por sessão em todo POST que muda estado e marque cookies de sessão com SameSite=Lax/Strict.",
      raw: { action: form.action, campos: form.campos, samesite },
    })

    if (findingId && resposta) {
      await registrarEvidence(scanId, "HTTP", evidencia, findingId)
    }
  }

  await registrarCoverage(
    scanId,
    "csrf",
    sinalizados > 0 ? "tested" : "clean",
    `${candidatos} formulário(s) sem token; ${sinalizados} sinalizado(s). SameSite=${samesite ?? "ausente"}.`
  )
}

