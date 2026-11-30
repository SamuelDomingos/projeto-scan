import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../../pipeline"
import { criarAchado, trechoResposta, urlsComParametros, urlComValorBruto, type Buscar } from "../comum"

const MAX_REDIRECT = 10
const PARAMETROS_REDIRECT = ["next", "url", "redirect", "return", "continue", "dest"]

export async function checkOpenRedirect(ctx: Contexto, buscar: Buscar): Promise<void> {
  const candidatos: Array<{ url: string; nome: string }> = []

  for (const url of urlsComParametros(ctx)) {
    let nomes: string[] = []
    try {
      nomes = [...new URL(url).searchParams.keys()]
    } catch {
      continue
    }

    for (const nome of nomes) {
      if (!PARAMETROS_REDIRECT.includes(nome.toLowerCase())) continue
      candidatos.push({ url, nome })
      if (candidatos.length >= MAX_REDIRECT) break
    }
    if (candidatos.length >= MAX_REDIRECT) break
  }

  if (candidatos.length === 0) {
    await registrarCoverage(ctx.scanId, "open-redirect", "skipped", "Nenhum parâmetro de redirect.")
    return
  }

  let achados = 0

  for (const { url, nome } of candidatos) {
    const alvo = urlComValorBruto(url, nome, encodeURIComponent("//evil.example"))
    const resposta = await buscar(alvo, { seguirRedirect: false })
    if (!resposta) continue

    const location = resposta.headers.location ?? ""
    if (!location.includes("evil.example")) continue

    achados += 1
    await criarAchado(
      ctx,
      {
        title: `Open redirect no parâmetro ${nome} de ${url}`,
        severity: "MEDIUM",
        tool: "checks",
        cwe: "CWE-601",
        url,
        asset: ctx.alvo,
        description: `O parâmetro ${nome} controla o destino do redirect (Location: ${location}).`,
        evidence: `HTTP ${resposta.status}\nLocation: ${location}`,
        reproduction: montarReproducao([
          `Envie o destino externo:\n   curl -s -i "${alvo}"`,
          "Confirme Location apontando para evil.example.",
          "Não navegue para o destino externo; apenas registre o redirect.",
        ]),
        remediation:
          "Valide o destino contra allowlist de domínios e use caminho relativo em redirects.",
        raw: { url, nome, location },
      },
      trechoResposta(resposta)
    )
  }

  await registrarCoverage(
    ctx.scanId,
    "open-redirect",
    achados > 0 ? "tested" : "clean",
    `${candidatos.length} parâmetro(s); ${achados} redirect(s) aberto(s).`
  )
}
