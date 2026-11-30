import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../../pipeline"
import { criarAchado, limitar, trechoResposta, type Buscar } from "../comum"

const MAX_DIRETORIOS = 5
const DIRETORIOS_COMUNS = ["/uploads/", "/backup/", "/files/", "/images/", "/assets/"]

export async function checkDirectoryListing(
  ctx: Contexto,
  home: string,
  buscar: Buscar
): Promise<void> {
  let origem: string

  try {
    origem = new URL(home).origin
  } catch {
    await registrarCoverage(ctx.scanId, "directory-listing", "skipped", "Home inválida.")
    return
  }

  let encontrados = 0

  for (const caminho of limitar(DIRETORIOS_COMUNS, MAX_DIRETORIOS)) {
    const url = `${origem}${caminho}`
    const resposta = await buscar(url)
    if (!resposta || resposta.status !== 200) continue
    if (!/<title>\s*index of/i.test(resposta.body)) continue

    encontrados += 1
    await criarAchado(
      ctx,
      {
        title: `Directory listing habilitado em ${url}`,
        severity: "LOW",
        tool: "checks",
        cwe: "CWE-548",
        url,
        asset: ctx.alvo,
        description: "O diretório lista arquivos publicamente, expondo nomes e conteúdo.",
        evidence: resposta.body.slice(0, 1_000),
        reproduction: montarReproducao([
          `Acesse o diretório:\n   curl -s "${url}"`,
          'Procure pelo título "Index of" e pela lista de arquivos.',
        ]),
        remediation:
          "Desabilite autoindex no servidor web e remova arquivos desnecessários do diretório público.",
        raw: { url },
      },
      trechoResposta(resposta)
    )
  }

  await registrarCoverage(
    ctx.scanId,
    "directory-listing",
    encontrados > 0 ? "tested" : "clean",
    `${encontrados} diretório(s) com listagem.`
  )
}
