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

const MAX_NOSQLI = 10

export async function checkNosqli(ctx: Contexto, buscar: Buscar): Promise<void> {
  const candidatos = limitar(urlsComParametros(ctx), MAX_NOSQLI)
  if (candidatos.length === 0) {
    await registrarCoverage(ctx.scanId, "nosqli", "skipped", "Nenhuma URL com parâmetro.")
    return
  }

  let achados = 0

  for (const url of candidatos) {
    const nome = primeiroParametro(url)
    if (!nome) continue

    const baseline = await buscar(url)
    if (!baseline) continue

    const alvo = urlComValorBruto(
      url,
      `${nome}[$ne]`,
      "1"
    )
    const resposta = await buscar(alvo)
    if (!resposta) continue

    // Tamanho de resposta sozinho gera falso positivo (página dinâmica muda
    // de tamanho por qualquer parâmetro): exigir sinal forte do driver NoSQL
    // ou mudança de status de erro para 200 com o operador.
    const erroNosql =
      /Mongo(Server)?Error|CastError|BSONTypeError|unknown (top level )?operator|Cannot cast|ObjectId|E11000/i
    const sinalErro = erroNosql.test(resposta.body) && !erroNosql.test(baseline.body)
    const mudouStatus = baseline.status >= 400 && resposta.status === 200

    if (!mudouStatus && !sinalErro) continue

    achados += 1
    await criarAchado(
      ctx,
      {
        title: `Possível NoSQL injection no parâmetro ${nome} de ${url}`,
        severity: "MEDIUM",
        tool: "checks",
        cwe: "CWE-943",
        url,
        asset: ctx.alvo,
        description:
          "O operador $ne mudou o status (erro→200) ou produziu erro típico de driver NoSQL. Confiança baixa: requer validação manual.",
        evidence: `Baseline: HTTP ${baseline.status} (${baseline.body.length} bytes)\nCom [$ne]: HTTP ${resposta.status} (${resposta.body.length} bytes)\nSinal: ${sinalErro ? "erro de driver NoSQL" : "status de erro virou 200"}`,
        reproduction: montarReproducao([
          `Compare o baseline:\n   curl -s -o /dev/null -w "%{http_code} %{size_download}\\n" "${url}"`,
          `Envie o operador:\n   curl -s -o /dev/null -w "%{http_code} %{size_download}\\n" "${alvo}"`,
          "Mudança de status ou erro de driver é indício, não prova: valide com conta de teste autorizada.",
        ]),
        remediation:
          "Valide tipos de entrada, rejeite operadores de objeto ($ne/$gt) e use queries parametrizadas.",
        raw: {
          url,
          nome,
          baselineStatus: baseline.status,
          status: resposta.status,
          sinalErro,
          confianca: "baixa",
        },
      },
      `Baseline:\n${trechoResposta(baseline, 600)}\n\nCom [$ne]:\n${trechoResposta(resposta, 600)}`
    )
  }

  await registrarCoverage(
    ctx.scanId,
    "nosqli",
    achados > 0 ? "tested" : "clean",
    `${candidatos.length} URL(s); ${achados} indício(s) de NoSQLi.`
  )
}
