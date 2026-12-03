import { join } from "node:path"
import { readFile } from "node:fs/promises"

import { checarCancelamento } from "../../cancel"
import { emitirEvento } from "../../events"
import { registrarCoverage, registrarObservacao, upsertAsset } from "../../graph"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto } from "../contexto"
import { cookieDoAlvo, hostDoUrl, limitar, pularSemProxy, tipoDoAlvo, urlEmEscopo } from "../util"

const MAX_ENDPOINTS = 5
const DINAMICO = /\.(php|asp|aspx|jsp|do|action|cgi)(\?|$)|\/api\/|\/(search|login|view|download|redirect|page|item|user|product)s?(\/|\?|$)/i

/**
 * Descoberta de parâmetros ocultos (arjun, GET, ritmo baixo). Cada parâmetro
 * achado vira URL com query, que alimenta checks ativos e DAST.
 */
export async function etapaArjun(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (await pularSemProxy(ctx, "arjun", "arjun")) return
  if (!(await ferramentaDisponivel("arjun"))) {
    await registrarCoverage(scanId, "arjun", "skipped", "Binário arjun ausente.")
    return
  }

  const candidatos = limitar(
    [...ctx.urls]
      .filter((u) => /^https?:\/\//i.test(u) && !u.includes("?") && urlEmEscopo(u, ctx) && DINAMICO.test(u))
      .sort(),
    MAX_ENDPOINTS
  )
  if (candidatos.length === 0) {
    await registrarCoverage(scanId, "arjun", "skipped", "Nenhum endpoint dinâmico sem parâmetro para sondar.")
    return
  }

  const cookie = cookieDoAlvo(ctx)
  let parametros = 0

  for (const [indice, url] of candidatos.entries()) {
    await checarCancelamento(scanId)
    const saida = join(ctx.diretorio, `arjun-${indice}.json`)
    await executarFerramenta({
      scanId,
      tool: "arjun",
      args: [
        "-u", url, "-m", "GET", "-t", "3", "-d", "0.3", "-T", "10",
        "--stable", "-q", "-oJ", saida,
        ...(cookie ? ["--headers", `Cookie: ${cookie}`] : []),
      ],
      timeoutMs: 150_000,
    })

    let dados: Record<string, { params?: string[] }> = {}
    try {
      dados = JSON.parse(await readFile(saida, "utf8")) as typeof dados
    } catch {
      continue
    }

    for (const [alvo, info] of Object.entries(dados)) {
      const nomes = (info.params ?? []).filter((n) => /^[\w.\-\[\]]{1,40}$/.test(n)).slice(0, 15)
      if (nomes.length === 0) continue
      parametros += nomes.length

      const host = hostDoUrl(alvo) ?? ctx.alvo
      const hostId = await upsertAsset(scanId, tipoDoAlvo(host), host, null, { fonte: "arjun" })
      for (const nome of nomes) {
        const comParam = `${alvo}${alvo.includes("?") ? "&" : "?"}${encodeURIComponent(nome)}=1`
        ctx.urls.add(comParam)
        ctx.urlsComParametros.add(comParam)
        await upsertAsset(scanId, "PARAMETER", `${alvo}#${nome}`, hostId, { fonte: "arjun", parametro: nome })
      }
      await registrarObservacao(scanId, hostId, "arjun", `Parâmetros ocultos em ${alvo}: ${nomes.join(", ")}`, { url: alvo, parametros: nomes })
    }
  }

  ctx.stats.urls = ctx.urls.size
  await registrarCoverage(scanId, "arjun", parametros > 0 ? "tested" : "clean", `${candidatos.length} endpoint(s) sondados; ${parametros} parâmetro(s) oculto(s).`)
  await emitirEvento(scanId, { type: "step.info", step: "arjun", message: `${parametros} parâmetro(s) oculto(s) adicionados ao DAST.` })
}
