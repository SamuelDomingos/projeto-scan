import { join } from "node:path"

import { config } from "../../config"
import { emitirEvento } from "../../events"
import { registrarCoverage, registrarObservacao, upsertAsset } from "../../graph"
import { checarCancelamento } from "../../cancel"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import { MAX_HOSTS, type Contexto } from "../contexto"
import {
  comProxy,
  arquivoDeEntrada,
  limitar,
  lerLinhas,
  salvarStats,
  hostEmEscopo,
  tipoDoAlvo,
  rotaDeLogout,
} from "../util"

// ---------------------------------------------------------------------------
// Crawl: katana → URL/ENDPOINT/PARAMETER
// ---------------------------------------------------------------------------

export async function etapaCrawl(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)
  await emitirEvento(scanId, {
    type: "step.started",
    step: "katana",
    message: "Rastreando endpoints e parâmetros…",
  })
  await salvarStats(ctx, 3)

  if (!(await ferramentaDisponivel("katana"))) {
    await registrarCoverage(scanId, "katana", "skipped", "Binário katana ausente.")
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "katana",
      message: "katana não está instalado; crawl não executado.",
      severity: "warn",
    })
    return
  }

  const alvos = limitar([...ctx.urls].sort((a, b) => a.localeCompare(b)), MAX_HOSTS)
  if (alvos.length === 0) {
    await registrarCoverage(scanId, "katana", "skipped", "Nenhuma URL base para rastrear.")
    return
  }

  const entrada = await arquivoDeEntrada(ctx.diretorio, "crawl-entrada.txt", alvos)
  const saida = join(ctx.diretorio, "katana.txt")

  const argsCrawl = [
    "-list",
    entrada,
    "-silent",
    "-d",
    "2",
    "-rl",
    "20",
    "-timeout",
    "10",
    "-jc",
    "-fr",
    "logout|signout|sign-out|logoff|sair",
    "-o",
    saida,
  ]

  const resultado = await executarFerramenta({
    scanId,
    tool: "katana",
    args: comProxy("katana", argsCrawl, ctx),
    timeoutMs: config.toolTimeoutMs,
  })

  const linhasArquivo = await lerLinhas(saida)
  const linhas =
    linhasArquivo.length > 0 ? linhasArquivo : resultado.stdout.split(/\r?\n/)

  const endpoints = new Set<string>()
  const parametros = new Set<string>()

  const absorver = async (entradaLinhas: string[]): Promise<void> => {
    for (const bruto of entradaLinhas) {
      const url = bruto.trim()
      if (!/^https?:\/\//i.test(url)) continue

      let parsed: URL
      try {
        parsed = new URL(url)
      } catch {
        continue
      }

      // Crawl pode trazer CDN/analytics de terceiros: ficam fora do escopo.
      if (!hostEmEscopo(parsed.hostname, ctx)) continue
      // Logout no meio do crawl derrubaria a sessão autenticada.
      if (rotaDeLogout(url)) continue

      ctx.urls.add(url)
      const hostId = await upsertAsset(
        scanId,
        tipoDoAlvo(parsed.hostname),
        parsed.hostname,
        null,
        { fonte: "katana" }
      )
      const urlId = await upsertAsset(scanId, "URL", url, hostId, {
        fonte: "katana",
      })

      const caminho = `${parsed.host}${parsed.pathname}`
      let endpointId = urlId

      if (parsed.pathname && parsed.pathname !== "/") {
        endpoints.add(caminho)
        endpointId = await upsertAsset(scanId, "ENDPOINT", caminho, urlId, {
          fonte: "katana",
          url,
        })
      }

      const nomesParametros = [...parsed.searchParams.keys()]

      for (const nome of nomesParametros) {
        const chave = `${nome}@${parsed.hostname}`
        parametros.add(chave)
        await upsertAsset(scanId, "PARAMETER", chave, endpointId, {
          fonte: "katana",
          nome,
          url,
        })
      }

      if (nomesParametros.length > 0) {
        ctx.urlsComParametros.add(url)
      }
    }
  }

  await absorver(linhas)

  // SPA: o crawl normal não executa JavaScript. Só quando quase nada veio,
  // tenta uma segunda passada com Chromium (katana -hl -sc).
  if (endpoints.size <= 2 && (await ferramentaDisponivel("chromium"))) {
    await emitirEvento(scanId, {
      type: "step.info",
      step: "katana",
      message:
        "Superfície quase vazia: segunda passada headless com Chromium (SPA/JavaScript).",
    })

    const saidaHeadless = join(ctx.diretorio, "katana-headless.txt")
    const argsHeadless = [
      "-list",
      entrada,
      "-silent",
      "-d",
      "2",
      "-rl",
      "20",
      "-timeout",
      "10",
      "-jc",
      "-fr",
      "logout|signout|sign-out|logoff|sair",
      "-hl",
      "-sc",
      "-ho",
      "--no-sandbox",
      "-o",
      saidaHeadless,
    ]

    const resultadoHeadless = await executarFerramenta({
      scanId,
      tool: "katana",
      args: comProxy("katana", argsHeadless, ctx),
      timeoutMs: config.toolTimeoutMs,
    })

    const linhasHeadless = await lerLinhas(saidaHeadless)
    await absorver(
      linhasHeadless.length > 0
        ? linhasHeadless
        : resultadoHeadless.stdout.split(/\r?\n/)
    )
  }

  ctx.stats.urls = ctx.urls.size
  ctx.stats.endpoints = endpoints.size
  ctx.stats.parametros = parametros.size

  await registrarObservacao(scanId, null, "katana", `Crawl de ${alvos.length} URL(s)`, {
    urls: ctx.urls.size,
    endpoints: limitar([...endpoints], 100),
    parametros: limitar([...parametros], 100),
  })
  await registrarCoverage(
    scanId,
    "katana",
    "tested",
    `${endpoints.size} endpoint(s) e ${parametros.size} parâmetro(s).`,
    null
  )
  await emitirEvento(scanId, {
    type: resultado.status === "OK" ? "step.completed" : "step.warn",
    step: "katana",
    message:
      resultado.status === "OK"
        ? `${endpoints.size} endpoint(s) e ${parametros.size} parâmetro(s) descobertos.`
        : `katana terminou com status ${resultado.status}.`,
    severity: resultado.status === "OK" ? null : "warn",
  })
  await salvarStats(ctx, 3)
}
