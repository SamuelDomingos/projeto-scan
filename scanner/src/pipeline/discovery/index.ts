import { config } from "../../config"
import { emitirEvento } from "../../events"
import {
  registrarCoverage,
  registrarEvidence,
  registrarObservacao,
  upsertAsset,
} from "../../graph"
import { gravarFinding } from "../../ai-steps"
import { checarCancelamento } from "../../cancel"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import { montarReproducao } from "../../repro"
import { MAX_ALVOS_FFUF, PALAVRAS_DISCOVERY, type Contexto } from "../contexto"
import {
  comProxy,
  arquivoDeEntrada,
  limitar,
  salvarStats,
  hostDoUrl,
  limparAnsi,
  tipoDoAlvo,
} from "../util"
import { classificarDescoberta } from "./classificacao"

// ---------------------------------------------------------------------------
// Discovery: ffuf com wordlist embutida
// ---------------------------------------------------------------------------

export type { DescobertaExposta } from "./classificacao"
export { NOMES_PAINEIS, classificarDescoberta } from "./classificacao"

export async function etapaDiscovery(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  await checarCancelamento(scanId)
  await emitirEvento(scanId, {
    type: "step.started",
    step: "ffuf",
    message: "Procurando caminhos comuns expostos…",
  })
  await salvarStats(ctx, 4)

  if (!(await ferramentaDisponivel("ffuf"))) {
    await registrarCoverage(scanId, "ffuf", "skipped", "Binário ffuf ausente.")
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "ffuf",
      message: "ffuf não está instalado; descoberta de conteúdo não executada.",
      severity: "warn",
    })
    return
  }

  const wordlist = await arquivoDeEntrada(
    ctx.diretorio,
    "descoberta.txt",
    PALAVRAS_DISCOVERY
  )

  const bases = limitar(
    [...ctx.urls]
      .filter((url) => url.startsWith("http") && !url.includes("?"))
      .map((url) => url.replace(/\/+$/, "")),
    MAX_ALVOS_FFUF
  )

  if (bases.length === 0) {
    await registrarCoverage(scanId, "ffuf", "skipped", "Nenhuma URL base HTTP para testar.")
    return
  }

  let encontrados = 0
  const vistos = new Set<string>()

  for (const base of bases) {
    await checarCancelamento(scanId)

    const urlFuzz = `${base}/FUZZ`
    const resultado = await executarFerramenta({
      scanId,
      tool: "ffuf",
      args: comProxy(
        "ffuf",
        [
          "-u",
          urlFuzz,
          "-w",
          wordlist,
          "-rate",
          "20",
          "-t",
          "10",
          "-mc",
          "200,204,301,302,401,403",
          "-s",
          "-timeout",
          "10",
        ],
        ctx
      ),
      timeoutMs: config.toolTimeoutMs,
    })

    let achadosUrl = 0

    for (const linha of limparAnsi(resultado.stdout).split(/\r?\n/)) {
      const url = linha.trim()
      if (!/^https?:\/\//i.test(url) || url.includes("FUZZ")) continue

      const host = hostDoUrl(url) ?? ctx.alvo
      const hostId = await upsertAsset(scanId, tipoDoAlvo(host), host, null, {
        fonte: "ffuf",
      })
      const urlId = await upsertAsset(scanId, "URL", url, hostId, { fonte: "ffuf" })
      ctx.urls.add(url)
      achadosUrl += 1

      await registrarObservacao(scanId, urlId, "ffuf", `Caminho encontrado: ${url}`, {
        url,
        base,
      })

      const classificada = classificarDescoberta(url)

      if (classificada && !vistos.has(url)) {
        vistos.add(url)

        const findingId = await gravarFinding(ctx, {
          title: classificada.titulo,
          severity: classificada.severidade,
          tool: "ffuf",
          cwe: classificada.cwe,
          url,
          asset: host,
          description: classificada.descricao,
          evidence: `ffuf encontrou ${url} (status aceitos: 200,204,301,302,401,403).`,
          reproduction: montarReproducao(classificada.passos),
          remediation: classificada.remediacao,
          raw: { url, base, origem: "ffuf" },
        })

        if (findingId) {
          await registrarEvidence(scanId, "HTTP", `ffuf match: ${url}`, findingId)
          ctx.stats.achados += 1
        }
      }
    }

    encontrados += achadosUrl
    await registrarCoverage(
      scanId,
      "ffuf",
      achadosUrl > 0 ? "tested" : "clean",
      `${achadosUrl} caminho(s) em ${base}.`,
      null
    )
  }

  ctx.stats.urls = ctx.urls.size
  await emitirEvento(scanId, {
    type: "step.completed",
    step: "ffuf",
    message: `${encontrados} caminho(s) adicional(is) encontrados em ${bases.length} base(s).`,
  })
  await salvarStats(ctx, 4)
}
