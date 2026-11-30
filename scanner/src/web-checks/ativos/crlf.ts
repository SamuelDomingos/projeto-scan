import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../../pipeline"
import {
  criarAchado,
  limitar,
  primeiroParametro,
  trechoResposta,
  urlsComParametros,
  urlComValorBruto,
  type Buscar,
} from "../comum"

const MAX_CRLF = 10
const VALOR_CRLF = "%0d%0aX-Injected:%20pscan"

export async function checkCrlf(ctx: Contexto, buscar: Buscar): Promise<void> {
  const candidatos = limitar(urlsComParametros(ctx), MAX_CRLF)
  if (candidatos.length === 0) {
    await registrarCoverage(ctx.scanId, "crlf", "skipped", "Nenhuma URL com parâmetro.")
    return
  }

  let achados = 0

  for (const url of candidatos) {
    const nome = primeiroParametro(url)
    if (!nome) continue

    const alvo = urlComValorBruto(url, nome, VALOR_CRLF)
    const resposta = await buscar(alvo)
    if (!resposta || !resposta.headers["x-injected"]) continue

    achados += 1
    await criarAchado(
      ctx,
      {
        title: `CRLF injection no parâmetro ${nome} de ${url}`,
        severity: "HIGH",
        tool: "checks",
        cwe: "CWE-113",
        url,
        asset: ctx.alvo,
        description: "A resposta contém o cabeçalho injetado X-Injected, indicando quebra de linha em header.",
        evidence: `X-Injected: ${resposta.headers["x-injected"]}\n\n${trechoResposta(resposta, 500)}`,
        reproduction: montarReproducao([
          `Envie a sequência CRLF:\n   curl -s -i "${alvo}"`,
          "Confirme o cabeçalho X-Injected: pscan na resposta.",
        ]),
        remediation:
          "Remova CR/LF de qualquer valor usado em cabeçalho e valide entrada no servidor.",
        raw: { url, nome },
      },
      trechoResposta(resposta)
    )
  }

  await registrarCoverage(
    ctx.scanId,
    "crlf",
    achados > 0 ? "tested" : "clean",
    `${candidatos.length} URL(s); ${achados} CRLF confirmado(s).`
  )
}
