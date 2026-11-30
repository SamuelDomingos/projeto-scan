import { registrarCoverage } from "../../graph"
import { urlEmEscopo } from "../../guard"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../../pipeline"
import { criarAchado, limitar, trechoResposta, type Buscar } from "../comum"

const MAX_SOURCEMAPS = 5

export async function checkSourceMaps(ctx: Contexto, buscar: Buscar): Promise<void> {
  const scripts = limitar(
    [...ctx.urls].filter(
      (url) => urlEmEscopo(url, ctx) && /\.js($|\?)/i.test(url)
    ),
    MAX_SOURCEMAPS
  )

  if (scripts.length === 0) {
    await registrarCoverage(ctx.scanId, "sourcemap", "skipped", "Nenhuma URL .js em escopo.")
    return
  }

  let encontrados = 0

  for (const script of scripts) {
    const urlMapa = `${script.split("?")[0]}.map`
    const resposta = await buscar(urlMapa)
    if (!resposta || resposta.status !== 200) continue
    if (!resposta.body.includes('"sources"')) continue

    let fontes: string[] = []

    try {
      const dado = JSON.parse(resposta.body) as { sources?: unknown }
      if (Array.isArray(dado.sources)) fontes = dado.sources.map(String)
    } catch {
      // Corpo não é JSON puro: segue com evidência textual.
    }

    if (fontes.length === 0 && !resposta.body.includes('"sources"')) continue

    encontrados += 1
    await criarAchado(
      ctx,
      {
        title: `Source map exposto: ${urlMapa}`,
        severity: "MEDIUM",
        tool: "checks",
        cwe: "CWE-540",
        url: urlMapa,
        asset: ctx.alvo,
        description: `O arquivo de mapa publica código-fonte${fontes.length > 0 ? ` (${fontes.length} fonte(s))` : ""}.`,
        evidence: resposta.body.slice(0, 1_500),
        reproduction: montarReproducao([
          `Baixe o source map:\n   curl -s "${urlMapa}"`,
          'Confirme a chave "sources" e caminhos de código original no JSON.',
          "Não publique nem redistribua o código obtido fora do escopo autorizado.",
        ]),
        remediation:
          "Não publique .map em produção ou restrinja o acesso a eles; remova sourcemaps de builds públicos.",
        raw: { urlMapa, fontes: fontes.slice(0, 20) },
      },
      trechoResposta(resposta)
    )
  }

  await registrarCoverage(
    ctx.scanId,
    "sourcemap",
    encontrados > 0 ? "tested" : "clean",
    `${scripts.length} script(s); ${encontrados} source map(s) exposto(s).`
  )
}
