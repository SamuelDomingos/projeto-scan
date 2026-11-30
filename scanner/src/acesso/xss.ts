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
// XSS DOM (Chromium headless) e armazenado
// ---------------------------------------------------------------------------

export function alvosComParametro(ctx: Contexto, maximo: number): string[] {
  return [...ctx.urlsComParametros]
    .filter((url) => urlEmEscopo(url, ctx))
    .slice(0, maximo)
}

export async function checarDomXss(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (ctx.egress !== "direct") {
    await registrarCoverage(scanId, "xss-dom", "skipped", "chromium não usa o SOCKS configurado")
    return
  }

  if (!(await ferramentaDisponivel("chromium"))) {
    await registrarCoverage(scanId, "xss-dom", "skipped", "Chromium ausente na imagem")
    return
  }

  const alvos = alvosComParametro(ctx, MAX_ALVOS_DOM)
  if (alvos.length === 0) {
    await registrarCoverage(scanId, "xss-dom", "skipped", "nenhuma URL com parâmetro")
    return
  }

  let achados = 0

  for (const url of alvos) {
    await checarCancelamento(scanId)

    const teste = new URL(url)
    const primeiro = [...teste.searchParams.keys()][0]
    if (!primeiro) continue
    teste.searchParams.set(
      primeiro,
      `pscan"><img src=x onerror="document.title='PWNDOM${segredo()}'">`
    )
    const marcador = `PWNDOM`

    // Refletido não é DOM: se o HTML cru já traz o payload, quem cobre é o
    // dalfox/HTML Injection. Só inspeciona DOM quando o cru não tem o script.
    const cru = await requisitar(teste.toString(), { timeoutMs: TIMEOUT })
    if (cru && /onerror\s*=\s*["']?document\.title/i.test(cru.body)) {
      continue
    }

    const resultado = await executarFerramenta({
      scanId,
      tool: "chromium",
      args: [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--virtual-time-budget=4000",
        "--dump-dom",
        teste.toString(),
      ],
      timeoutMs: 35_000,
    })

    const dom = `${resultado.stdout}\n${resultado.stderr}`
    if (!dom.includes(marcador)) continue
    if (!/<title[^>]*>[^<]*PWNDOM/i.test(dom)) continue

    achados += 1
    const evidencia = [
      `GET ${teste.toString()}`,
      "Chromium headless executou o JavaScript da página.",
      "O título do DOM final mudou para PWNDOM, provando execução de script no contexto da página.",
      dom.slice(0, 600),
    ].join("\n")

    const findingId = await gravarFinding(ctx, {
      title: `XSS DOM confirmado em ${url}`,
      severity: "HIGH",
      tool: "chromium",
      cwe: "CWE-79",
      url: teste.toString(),
      asset: ctx.alvo,
      description:
        "Parâmetro controlado chega a um sink do DOM e executa script após o carregamento da página (confirmado em navegador headless).",
      evidence: evidencia,
      reproduction: montarReproducao([
        `Abra ${teste.toString()} em navegador de teste.`,
        "O payload do parâmetro é interpretado por JavaScript e altera o DOM.",
        "Confirme pelo título da página ou pelo console; use apenas payload inofensivo.",
      ]),
      remediation:
        "Evite innerHTML/eval com dados de URL; use textContent e sanitização de DOM; aplique CSP restritiva.",
      raw: { url, parametro: primeiro },
    })

    if (findingId) ctx.stats.achados += 1
  if (findingId) await registrarEvidence(scanId, "HTTP", evidencia, findingId)
    break
  }

  await registrarCoverage(
    scanId,
    "xss-dom",
    alvos.length > 0 ? "tested" : "clean",
    `${alvos.length} alvo(s) executado(s) no Chromium headless; ${achados} com execução de script.`
  )
}

export const MARCADOR_ARMAZENADO = "pscanStored"

export async function checarArmazenado(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!autorizado(ctx) || !ctx.cookie) {
    await registrarCoverage(
      scanId,
      "stored-xss",
      "skipped",
      "exige sessão autenticada + autorização de exploração"
    )
    return
  }

  const formularios = ctx.formulariosPost.filter(
    (form) =>
      urlEmEscopo(form.action, ctx) &&
      !form.campos.some((nome) => MARCADOR_TOKEN.test(nome))
  )
  if (formularios.length === 0) {
    await registrarCoverage(scanId, "stored-xss", "skipped", "nenhum formulário POST simples")
    return
  }

  let tentados = 0
  let persistiu = false

  for (const form of formularios.slice(0, MAX_ARMAZENADO)) {
    await checarCancelamento(scanId)
    tentados += 1

    const payload = `<b id="${MARCADOR_ARMAZENADO}">pscan</b>`
    const params = new URLSearchParams(form.data)
    const chave = [...params.keys()].find((nome) => !MARCADOR_TOKEN.test(nome))
    if (!chave) continue
    params.set(chave, payload)

    const resposta = await requisitar(form.action, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        ...(ctx.cookie ? { cookie: ctx.cookie } : {}),
      },
      body: params.toString(),
      seguirRedirect: true,
      timeoutMs: TIMEOUT,
    })
    if (!resposta || resposta.status >= 400) continue

    for (const pagina of new Set([form.pagina, form.action, resposta.url])) {
      if (!urlEmEscopo(pagina, ctx)) continue
      const leitura = await requisitar(pagina, {
        headers: ctx.cookie ? { cookie: ctx.cookie } : {},
        timeoutMs: TIMEOUT,
      })
      if (!leitura || leitura.status >= 400) continue
      if (!leitura.body.includes(payload)) continue

      persistiu = true
      const evidencia = [
        `POST ${form.action} com campo ${chave}=${payload}`,
        `GET ${pagina} devolveu a marcação sem escape.`,
        `HTTP ${leitura.status}`,
      ].join("\n")

      const findingId = await gravarFinding(ctx, {
        title: `HTML armazenado em ${pagina} (campo ${chave})`,
        severity: "MEDIUM",
        tool: "stored-xss",
        cwe: "CWE-80",
        url: pagina,
        asset: ctx.alvo,
        description:
          "A marcação enviada pelo formulário é persistida e devolvida sem escape na página. Combinada com payload de script, vira XSS armazenado.",
        evidence: evidencia,
        reproduction: montarReproducao([
          `Autentique-se e abra ${form.pagina}.`,
          `Envie o valor ${payload} no campo ${chave}.`,
          `Recarregue ${pagina} e confirme a marcação ativa no HTML.`,
          "Use apenas marcação inofensiva; não envie script.",
        ]),
        remediation:
          "Escapar a saída no contexto correto (HTML) e sanitizar entrada; aplique CSP.",
        raw: { action: form.action, pagina, campo: chave },
      })
      if (findingId) ctx.stats.achados += 1
  if (findingId) await registrarEvidence(scanId, "HTTP", evidencia, findingId)
      break
    }
  }

  await registrarCoverage(
    scanId,
    "stored-xss",
    tentados > 0 ? "tested" : "clean",
    `${tentados} formulário(s) testado(s); persistência de marcação: ${persistiu ? "sim" : "não"}.`
  )
}

