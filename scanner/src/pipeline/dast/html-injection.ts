import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import { gravarFinding, reproducaoIa } from "../../ai-steps"
import { checarCancelamento } from "../../cancel"
import { config } from "../../config"
import { emitirEvento } from "../../events"
import {
  atualizarHipotese,
  criarHipotese,
  registrarCoverage,
  registrarEvidence,
  upsertAsset,
} from "../../graph"
import { urlEmEscopo } from "../../guard"
import { requisitar } from "../../http"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import { assetDaUrl } from "./comum"
import { MAX_ALVOS_DAST, MAX_ALVOS_POST, type Contexto, type AlvoDast } from "../contexto"
import {
  cookieDoAlvo,
  comProxy,
  hostDoUrl,
  comandoExecutado,
  lerLinhas,
  limparAnsi,
  salvarStats,
  tipoDoAlvo,
  limitar,
  parametrosDoUrl,
  temParametros,
} from "../util"

export async function dastHtmlInjection(
  ctx: Contexto,
  alvos: string[]
): Promise<void> {
  const { scanId } = ctx

  if (ctx.egress !== "direct") {
    await registrarCoverage(
      scanId,
      "html-injection",
      "skipped",
      "sem suporte a proxy (fetch do worker não passa por SOCKS)"
    )
    return
  }

  let testados = 0
  let achados = 0

  for (const url of alvos.slice(0, MAX_ALVOS_DAST)) {
    await checarCancelamento(scanId)

    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      continue
    }

    const nomes = [...parsed.searchParams.keys()]
      .filter((nome) => nome && !nome.toLowerCase().startsWith("utm_"))
      .slice(0, 4)

    if (nomes.length === 0) continue

    const hipoteseId = await criarHipotese(scanId, {
      technique: "html-injection",
      rationale: `Reflexão de HTML sem escape no parâmetro ${nomes[0]} de ${url}.`,
      confidence: 40,
    })

    let achouAqui = false

    for (const nome of nomes) {
      const marcador = `pscan${Math.random().toString(36).slice(2, 10)}`
      const payload = `<h1 id="${marcador}">pscan</h1>`
      const teste = new URL(url)
      teste.searchParams.set(nome, payload)

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 10_000)
      const cookieSessao = cookieDoAlvo(ctx)

      try {
        const resposta = await fetch(teste.toString(), {
          redirect: "follow",
          signal: controller.signal,
          headers: {
            "user-agent": "project-scan/0.1 (teste autorizado)",
            ...(cookieSessao ? { cookie: cookieSessao } : {}),
          },
        })

        const corpo = (await resposta.text()).slice(0, 200_000)
        const indice = corpo.indexOf(marcador)
        if (indice < 0) continue

        const evidencia = [
          `GET ${teste.toString()}`,
          `HTTP ${resposta.status}`,
          "",
          corpo.slice(Math.max(0, indice - 160), indice + 260),
        ].join("\n")

        const findingId = await gravarFinding(ctx, {
          title: `HTML Injection confirmada em ${parsed.host} (${nome})`,
          severity: "MEDIUM",
          tool: "htmli",
          cwe: "CWE-80",
          url: teste.toString(),
          asset: parsed.host,
          description: `O parâmetro "${nome}" reflete marcação HTML sem escape. Isso permite injetar conteúdo na página e, combinado com outros vetores, escalar para XSS.`,
          evidence: evidencia,
          remediation:
            "Escapar HTML na saída (context-aware encoding), validar entrada e aplicar Content-Security-Policy restritiva.",
          reproduction: await reproducaoIa(ctx, "htmli", teste.toString(), evidencia, [
            `Confirme a reflexão: curl -i "${teste.toString()}"`,
            `Procure o marcador "${marcador}" no corpo da resposta.`,
            "Se o elemento voltar sem escape, a injeção está confirmada.",
          ]),
          raw: { parametro: nome, status: resposta.status, marcador },
        })

        if (!findingId) continue

        await registrarEvidence(scanId, "HTTP", evidencia, findingId)
        ctx.stats.achados += 1
        achados += 1
        achouAqui = true

        await emitirEvento(scanId, {
          type: "step.completed",
          step: "dast",
          message: `Achado confirmado: HTML Injection em ${url} (${nome}).`,
        })
        break
      } catch {
        // Timeout/erro de rede: segue para o próximo parâmetro.
      } finally {
        clearTimeout(timer)
      }
    }

    testados += 1
    await atualizarHipotese(hipoteseId, achouAqui ? "CONFIRMED" : "REJECTED")
    await registrarCoverage(
      scanId,
      "html-injection",
      achouAqui ? "tested" : "clean",
      achouAqui
        ? `HTML Injection confirmada em ${url}.`
        : `Nenhuma reflexão HTML crua em ${url}.`
    )
  }

  if (testados > 0) {
    await emitirEvento(scanId, {
      type: "step.completed",
      step: "dast",
      message: `HTML Injection: ${achados} achado(s) em ${testados} URL(s).`,
    })
  }
}

