import { checarCancelamento } from "../../cancel"
import { gravarFinding } from "../../ai-steps"
import { emitirEvento } from "../../events"
import { registrarCoverage, registrarEvidence, registrarObservacao, upsertAsset } from "../../graph"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import { PALAVRAS_API, PALAVRAS_DISCOVERY, type Contexto } from "../contexto"
import { classificarDescoberta } from "../discovery"
import { arquivoDeEntrada, cookieDoAlvo, hostDoUrl, limitar, pularSemProxy, tipoDoAlvo } from "../util"

const MAX_BASES = 2

/** Descoberta recursiva (profundidade 2) com feroxbuster, em ritmo baixo. */
export async function etapaFerox(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (await pularSemProxy(ctx, "feroxbuster", "feroxbuster")) return
  if (!(await ferramentaDisponivel("feroxbuster"))) {
    await registrarCoverage(scanId, "feroxbuster", "skipped", "Binário feroxbuster ausente.")
    return
  }

  const bases = limitar(
    [...ctx.urls].filter((u) => /^https?:\/\//i.test(u) && !u.includes("?")).map((u) => new URL(u).origin).filter((o, i, l) => l.indexOf(o) === i),
    MAX_BASES
  )
  if (bases.length === 0) {
    await registrarCoverage(scanId, "feroxbuster", "skipped", "Nenhuma URL base HTTP.")
    return
  }

  const lista = await arquivoDeEntrada(ctx.diretorio, "ferox.txt", [...PALAVRAS_DISCOVERY, ...PALAVRAS_API])
  const cookie = cookieDoAlvo(ctx)
  let novos = 0
  const vistos = new Set<string>()

  for (const base of bases) {
    await checarCancelamento(scanId)
    const r = await executarFerramenta({
      scanId,
      tool: "feroxbuster",
      args: [
        "--url", base, "--wordlist", lista, "--depth", "2",
        "--rate-limit", "20", "--threads", "10", "--timeout", "10",
        "--status-codes", "200,204,301,302,401,403",
        "--no-state", "--quiet", "--json", "--dont-extract-links", "--time-limit", "4m",
        ...(cookie ? ["--headers", `Cookie: ${cookie}`] : []),
      ],
      timeoutMs: 300_000,
    })

    for (const linha of r.stdout.split(/\r?\n/)) {
      if (!linha.trim().startsWith("{")) continue
      let item: { type?: string; url?: string; status?: number }
      try {
        item = JSON.parse(linha) as typeof item
      } catch {
        continue
      }
      const url = item.url ?? ""
      if (item.type !== "response" || !/^https?:\/\//i.test(url) || vistos.has(url)) continue
      vistos.add(url)

      const host = hostDoUrl(url) ?? ctx.alvo
      const hostId = await upsertAsset(scanId, tipoDoAlvo(host), host, null, { fonte: "feroxbuster" })
      const urlId = await upsertAsset(scanId, "URL", url, hostId, { fonte: "feroxbuster" })
      if (!ctx.urls.has(url)) novos += 1
      ctx.urls.add(url)
      await registrarObservacao(scanId, urlId, "feroxbuster", `Caminho encontrado (${item.status}): ${url}`, { url, status: item.status })

      const classificada = classificarDescoberta(url)
      if (!classificada) continue
      const findingId = await gravarFinding(ctx, {
        title: classificada.titulo,
        severity: classificada.severidade,
        tool: "feroxbuster",
        cwe: classificada.cwe,
        url,
        asset: host,
        description: classificada.descricao,
        evidence: `feroxbuster encontrou ${url} (status ${item.status}).`,
        reproduction: montarReproducao(classificada.passos),
        remediation: classificada.remediacao,
        raw: { url, base, origem: "feroxbuster" },
      })
      if (findingId) {
        await registrarEvidence(scanId, "HTTP", `feroxbuster match: ${url} [${item.status}]`, findingId)
        ctx.stats.achados += 1
      }
    }
  }

  ctx.stats.urls = ctx.urls.size
  await registrarCoverage(scanId, "feroxbuster", vistos.size > 0 ? "tested" : "clean", `${vistos.size} caminho(s) em ${bases.length} base(s); ${novos} novo(s).`)
  await emitirEvento(scanId, { type: "step.info", step: "feroxbuster", message: `${novos} caminho(s) novos pela descoberta recursiva.` })
}
