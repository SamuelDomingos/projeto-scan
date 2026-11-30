import { emitirEvento } from "../../events"
import { registrarCoverage } from "../../graph"
import { checarCancelamento } from "../../cancel"
import { requisitar } from "../../http"
import { urlEmEscopo } from "../../guard"
import type { Contexto } from "../contexto"
import { desescapar, extrairEndpointsBundle } from "./bundle-endpoints"
import { anotarBundleSupabase, temSupabaseNoBundle } from "./bundle-supabase"
import { coletarSegredos, publicarSegredos, type Segredo } from "./js-secrets"

export async function extrairEndpointsJs(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (ctx.egress !== "direct") {
    await registrarCoverage(scanId, "js-endpoints", "skipped", "sem suporte a proxy")
    return
  }

  let scripts = [...ctx.urls]
    .filter((url) => /\.js(\?|$)/i.test(url) && urlEmEscopo(url, ctx))
    .slice(0, 10)

  // Fallback: SPA pode não listar .js no crawl; lê o HTML e pega os <script src>.
  if (scripts.length < 12) {
    const host = ctx.vivos.values().next().value ?? ctx.alvo
    const candidatas = [
      ...[...ctx.urls].slice(0, 3),
      `https://${host}`,
      `http://${host}`,
    ].filter((url) => urlEmEscopo(url, ctx))

    const encontrados = new Set<string>()

    for (const home of candidatas) {
      if (encontrados.size >= 4) break

      const respostaHome = await requisitar(home, {
        timeoutMs: 10_000,
        maxBytes: 400_000,
        seguirRedirect: true,
        validarUrl: (destino) => urlEmEscopo(destino, ctx),
      })
      if (!respostaHome || respostaHome.status >= 400) continue

      const regexScript =
        /<(?:script|link)[^>]+(?:src|href)=["']([^"']+\.js[^"']*)["']/gi
      let casamento: RegExpExecArray | null

      while ((casamento = regexScript.exec(respostaHome.body)) !== null) {
        try {
          const url = new URL(
            casamento[1] ?? "",
            new URL(respostaHome.url).origin
          ).toString()
          if (urlEmEscopo(url, ctx)) encontrados.add(url)
        } catch {
          // src inválido: ignora.
        }
      }
    }

    if (encontrados.size > 0) {
      scripts = [...encontrados].slice(0, 12)
      for (const url of scripts) ctx.urls.add(url)
    }
  }

  if (scripts.length === 0) {
    await registrarCoverage(scanId, "js-endpoints", "skipped", "Nenhum script JS em escopo.")
    return
  }

  const encontrados = new Set<string>()
  const segredos = new Map<string, Segredo>()

  for (const script of scripts) {
    await checarCancelamento(scanId)

    const resposta = await requisitar(script, {
      timeoutMs: 10_000,
      maxBytes: 1_200_000,
      validarUrl: (destino) => urlEmEscopo(destino, ctx),
    })

    if (!resposta || resposta.status >= 400) continue

    const corpo = desescapar(resposta.body)

    await extrairEndpointsBundle(ctx, script, corpo, encontrados)
    anotarBundleSupabase(ctx, corpo, script)
    coletarSegredos(corpo, script, temSupabaseNoBundle(corpo, script), segredos)
  }

  const segredosPublicados = await publicarSegredos(ctx, segredos)

  await registrarCoverage(
    scanId,
    "js-secrets",
    segredos.size > 0 ? "tested" : "clean",
    `${segredosPublicados} segredo(s) reportado(s) em ${scripts.length} script(s); ${segredos.size} candidato(s).`
  )

  await registrarCoverage(
    scanId,
    "js-endpoints",
    encontrados.size > 0 ? "tested" : "clean",
    `${encontrados.size} endpoint(s) de API extraídos de ${scripts.length} script(s).`
  )

  if (encontrados.size > 0) {
    await emitirEvento(scanId, {
      type: "step.completed",
      step: "js-endpoints",
      message: `${encontrados.size} endpoint(s) de API descobertos no JavaScript.`,
    })
  }
}
