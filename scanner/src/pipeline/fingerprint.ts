import { join } from "node:path"

import { config } from "../config"
import { emitirEvento } from "../events"
import {
  atualizarHipotese,
  criarHipotese,
  registrarCoverage,
  registrarEvidence,
  registrarFinding,
  criarLinkAchados,
  listarFindings,
  registrarObservacao,
  upsertAsset,
} from "../graph"
import { gravarFinding, reproducaoIa } from "../ai-steps"
import { checarCancelamento } from "../cancel"
import { executarFerramenta, ferramentaDisponivel } from "../runner"
import { requisitar } from "../http"
import { urlEmEscopo } from "../guard"
import { montarReproducao } from "../repro"
import { normalizarHost } from "../guard"
import type { FindingInput, FindingResumo } from "../db"

import {
  SEVERIDADES,
  MAX_HOSTS,
  MAX_URLS_NUCLEI,
  MAX_ALVOS_FFUF,
  MAX_ALVOS_DAST,
  MAX_ALVOS_POST,
  MAX_ALVOS_WHATWEB,
  PORTAS_SENSIVEIS,
  PALAVRAS_DISCOVERY,
  MAPA_TAGS_NUCLEI,
  TAGS_NUCLEI_PADRAO,
  TAGS_NUCLEI_RAPIDAS,
  TAGS_NUCLEI_ATIVAS,
  type Contexto,
  type Severidade,
  type Porta,
  type AlvoDast,
  type HttpxResultado,
} from "./contexto"
import {
  comProxy,
  arquivoDeEntrada,
  limitar,
  lerLinhas,
  salvarStats,
  hostDoUrl,
  temParametros,
  parametrosDoUrl,
  hostEmEscopo,
  tipoDoAlvo,
  limparAnsi,
  comandoExecutado,
  pularSemProxy,
  rotaDeLogout,
  urlEmEscopo as _urlEmEscopo,
} from "./util"

// ---------------------------------------------------------------------------
// Fingerprint: httpx + whatweb
// ---------------------------------------------------------------------------

export async function etapaFingerprint(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)
  await emitirEvento(scanId, {
    type: "step.started",
    step: "fingerprint",
    message: `Identificando tecnologias em ${ctx.hosts.size} host(s)…`,
  })
  await salvarStats(ctx, 2)

  const entradas = ctx.urls.size > 0 ? [...ctx.urls] : [...ctx.hosts]

  const entrada = await arquivoDeEntrada(
    ctx.diretorio,
    "fingerprint-hosts.txt",
    limitar(entradas, MAX_HOSTS)
  )

  if (await ferramentaDisponivel("httpx")) {
    const saida = join(ctx.diretorio, "httpx.jsonl")

    const resultado = await executarFerramenta({
      scanId,
      tool: "httpx",
      args: comProxy(
        "httpx",
        [
          "-l",
          entrada,
          "-silent",
          "-json",
          "-tech-detect",
          "-title",
          "-status-code",
          "-o",
          saida,
          "-threads",
          "20",
          "-timeout",
          "15",
          "-retries",
          "1",
        ],
        ctx
      ),
      timeoutMs: config.toolTimeoutMs,
    })

    const linhasArquivo = await lerLinhas(saida)
    const linhas =
      linhasArquivo.length > 0 ? linhasArquivo : resultado.stdout.split(/\r?\n/)

    for (const linha of linhas) {
      try {
        const dado = JSON.parse(linha) as HttpxResultado
        const url = dado.url
        if (!url) continue

        // Só ativos do alvo entram no grafo e nas etapas ativas.
        if (!urlEmEscopo(url, ctx)) continue

        const host = dado.host ?? hostDoUrl(url) ?? ctx.alvo
        if (!hostEmEscopo(host, ctx)) continue

        ctx.vivos.add(host)
        ctx.urls.add(url)

        const hostId = await upsertAsset(scanId, tipoDoAlvo(host), host, null, {
          fonte: "httpx",
        })
        const urlId = await upsertAsset(scanId, "URL", url, hostId, {
          statusCode: dado.status_code ?? null,
          title: dado.title ?? null,
        })

        for (const tecnologia of dado.tech ?? []) {
          const nome = tecnologia.trim()
          if (!nome) continue
          ctx.tecnologias.add(nome.toLowerCase())
          await upsertAsset(scanId, "TECHNOLOGY", nome, urlId, {
            fonte: "httpx",
            url,
          })
        }

        await registrarObservacao(
          scanId,
          urlId,
          "httpx",
          `${dado.status_code ?? "?"} ${dado.title ?? url}`,
          {
            url,
            statusCode: dado.status_code ?? null,
            title: dado.title ?? null,
            tech: dado.tech ?? [],
            webserver: dado.webserver ?? null,
          }
        )
      } catch {
        // Linha fora do formato JSON: ignora.
      }
    }

    await registrarCoverage(
      scanId,
      "httpx",
      "tested",
      `${ctx.urls.size} URL(s) HTTP(S) respondendo.`,
      null
    )
    await emitirEvento(scanId, {
      type: resultado.status === "OK" ? "step.completed" : "step.warn",
      step: "httpx",
      message:
        resultado.status === "OK"
          ? `${ctx.vivos.size} host(s) respondendo; ${ctx.urls.size} URL(s) HTTP(S).`
          : `httpx terminou com status ${resultado.status}.`,
      severity: resultado.status === "OK" ? null : "warn",
    })
  } else {
    await registrarCoverage(scanId, "httpx", "skipped", "Binário httpx ausente.")
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "httpx",
      message: "httpx não está instalado; fingerprint HTTP limitado.",
      severity: "warn",
    })
  }

  if (ctx.vivos.size === 0) {
    for (const host of limitar([...ctx.hosts], 20)) {
      ctx.vivos.add(host)
      ctx.urls.add(`https://${host}`)
      ctx.urls.add(`http://${host}`)
    }
  }

  ctx.stats.hostsVivos = ctx.vivos.size
  ctx.stats.tecnologias = ctx.tecnologias.size
  ctx.stats.urls = ctx.urls.size

  await whatweb(ctx)
  await salvarStats(ctx, 2)
}

export async function whatweb(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (await pularSemProxy(ctx, "whatweb", "whatweb")) return

  if (ctx.vivos.size === 0) {
    await registrarCoverage(scanId, "whatweb", "skipped", "Nenhum host HTTP vivo.")
    return
  }

  if (!(await ferramentaDisponivel("whatweb"))) {
    await registrarCoverage(scanId, "whatweb", "skipped", "Binário whatweb ausente.")
    await emitirEvento(scanId, {
      type: "step.info",
      step: "whatweb",
      message: "whatweb não está instalado; fingerprint seguirá só com httpx.",
    })
    return
  }

  const alvos = limitar(
    [...ctx.urls].filter((url) => url.startsWith("http")),
    MAX_ALVOS_WHATWEB
  )
  if (alvos.length === 0) {
    await registrarCoverage(scanId, "whatweb", "skipped", "Sem URL HTTP para analisar.")
    return
  }

  const entrada = await arquivoDeEntrada(ctx.diretorio, "whatweb-alvos.txt", alvos)

  const resultado = await executarFerramenta({
    scanId,
    tool: "whatweb",
    args: ["--quiet", "--log-brief=-", "-i", entrada],
    timeoutMs: config.toolTimeoutMs,
  })

  let identificados = 0

  for (const linha of limparAnsi(resultado.stdout).split(/\r?\n/)) {
    const casamento = /^(\S+)\s+\[([^\]]*)\]\s*(.*)$/.exec(linha.trim())
    if (!casamento) continue

    const url = casamento[1] ?? ""
    const restante = casamento[3] ?? ""
    if (!url.startsWith("http")) continue

    const host = hostDoUrl(url) ?? ctx.alvo
    const hostId = await upsertAsset(scanId, tipoDoAlvo(host), host, null, {
      fonte: "whatweb",
    })
    const urlId = await upsertAsset(scanId, "URL", url, hostId, { fonte: "whatweb" })
    const tecnologias = restante
      .split(",")
      .map((item) => item.trim().split("[")[0]?.trim() ?? "")
      .filter(Boolean)

    for (const tecnologia of tecnologias) {
      ctx.tecnologias.add(tecnologia.toLowerCase())
      await upsertAsset(scanId, "TECHNOLOGY", tecnologia, urlId, {
        fonte: "whatweb",
        url,
      })
      identificados += 1
    }

    await registrarObservacao(scanId, urlId, "whatweb", `Fingerprint de ${url}`, {
      url,
      tecnologias,
    })
  }

  ctx.stats.tecnologias = ctx.tecnologias.size
  await registrarCoverage(
    scanId,
    "whatweb",
    "tested",
    `${identificados} tecnologia(s) identificadas.`,
    null
  )
  await emitirEvento(scanId, {
    type: resultado.status === "OK" ? "step.completed" : "step.warn",
    step: "whatweb",
    message:
      resultado.status === "OK"
        ? `${ctx.tecnologias.size} tecnologia(s) distintas identificadas.`
        : `whatweb terminou com status ${resultado.status}.`,
    severity: resultado.status === "OK" ? null : "warn",
  })
}

