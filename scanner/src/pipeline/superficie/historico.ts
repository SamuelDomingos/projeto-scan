import { checarCancelamento } from "../../cancel"
import { config } from "../../config"
import { emitirEvento } from "../../events"
import { registrarCoverage, registrarObservacao, upsertAsset } from "../../graph"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto } from "../contexto"
import { arquivoDeEntrada, ehDominio, hostDoUrl, limitar, lerLinhas, tipoDoAlvo, urlEmEscopo } from "../util"

const MAX_HISTORICAS = 400
const EXTENSOES_IGNORADAS = "png,jpg,jpeg,gif,svg,ico,css,woff,woff2,ttf,eot,mp4,webp,pdf"

/**
 * URLs históricas (Wayback, CommonCrawl, OTX) com gau: acham endpoints que o
 * crawl nunca vê. Consulta fontes externas com o nome do domínio (como o
 * crt.sh); desligue com URLS_HISTORICAS=false. Só mantém o que ainda responde.
 */
export async function etapaHistorico(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  const dominio = (ctx.scan.domainName || ctx.alvo).toLowerCase()

  if (!config.urlsHistoricas) {
    await registrarCoverage(scanId, "gau", "skipped", "URLS_HISTORICAS=false.")
    return
  }
  if (ctx.egress !== "direct") {
    await registrarCoverage(scanId, "gau", "skipped", "egress não direct: consulta externa sem proxy.")
    return
  }
  if (!ehDominio(dominio)) {
    await registrarCoverage(scanId, "gau", "skipped", "Alvo não é um domínio.")
    return
  }
  if (!(await ferramentaDisponivel("gau"))) {
    await registrarCoverage(scanId, "gau", "skipped", "Binário gau ausente.")
    return
  }

  await checarCancelamento(scanId)
  const r = await executarFerramenta({
    scanId,
    tool: "gau",
    args: ["--threads", "3", "--providers", "wayback,commoncrawl,otx", "--blacklist", EXTENSOES_IGNORADAS, "--timeout", "20", dominio],
    timeoutMs: 180_000,
  })

  const candidatas = [...new Set(
    r.stdout.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^https?:\/\//i.test(l))
  )].filter((url) => urlEmEscopo(url, ctx))

  // Prioriza URLs com parâmetro: alimentam os checks e o DAST.
  candidatas.sort((a, b) => Number(b.includes("?")) - Number(a.includes("?")))
  const lote = limitar(candidatas, MAX_HISTORICAS)

  if (lote.length === 0) {
    await registrarCoverage(scanId, "gau", "clean", "Nenhuma URL histórica em escopo.")
    return
  }

  // Só entra no contexto o que ainda responde (httpx), evitando URL morta.
  let vivas = lote
  if (await ferramentaDisponivel("httpx")) {
    const entrada = await arquivoDeEntrada(ctx.diretorio, "historicas.txt", lote)
    const saida = `${ctx.diretorio}/historicas-vivas.txt`
    const h = await executarFerramenta({
      scanId,
      tool: "httpx",
      args: ["-l", entrada, "-silent", "-nc", "-rl", "20", "-mc", "200,204,301,302,401,403", "-o", saida],
      timeoutMs: 180_000,
    })
    const lidas = (await lerLinhas(saida)).map((l) => l.split(/\s+/)[0] ?? "").filter((l) => /^https?:\/\//i.test(l))
    const fallback = h.stdout.split(/\r?\n/).map((l) => l.split(/\s+/)[0] ?? "").filter((l) => /^https?:\/\//i.test(l))
    const confirmadas = lidas.length > 0 ? lidas : fallback
    vivas = confirmadas.length > 0 ? confirmadas : []
  }

  let novas = 0
  for (const url of vivas) {
    if (ctx.urls.has(url)) continue
    ctx.urls.add(url)
    if (url.includes("?")) ctx.urlsComParametros.add(url)
    novas += 1
    const host = hostDoUrl(url) ?? ctx.alvo
    const hostId = await upsertAsset(scanId, tipoDoAlvo(host), host, null, { fonte: "gau" })
    await upsertAsset(scanId, "URL", url, hostId, { fonte: "gau" })
  }

  ctx.stats.urls = ctx.urls.size
  await registrarObservacao(scanId, null, "gau", `${novas} URL(s) históricas ainda ativas.`, {
    candidatas: candidatas.length,
    confirmadas: vivas.length,
  })
  await registrarCoverage(scanId, "gau", novas > 0 ? "tested" : "clean", `${candidatas.length} histórica(s); ${novas} nova(s) ainda ativa(s).`)
  await emitirEvento(scanId, {
    type: "step.info",
    step: "gau",
    message: `${novas} URL(s) históricas ativas adicionadas à superfície.`,
  })
}
