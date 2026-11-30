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

const MAX_SSTI = 10
const PAYLOADS_SSTI = ["${7*7}", "{{7*7}}", "<%= 7*7 %>"]

export async function checkSsti(ctx: Contexto, buscar: Buscar): Promise<void> {
  const candidatos = limitar(urlsComParametros(ctx), MAX_SSTI)
  if (candidatos.length === 0) {
    await registrarCoverage(ctx.scanId, "ssti", "skipped", "Nenhuma URL com parâmetro.")
    return
  }

  let achados = 0

  for (const url of candidatos) {
    const nome = primeiroParametro(url)
    if (!nome) continue

    for (const payload of PAYLOADS_SSTI) {
      const alvo = urlComValorBruto(url, nome, encodeURIComponent(payload))
      const resposta = await buscar(alvo)
      if (!resposta) continue

      const corpo = resposta.body
      const indice = corpo.indexOf(payload)
      if (indice < 0) continue

      const janela = corpo.slice(Math.max(0, indice - 120), indice + payload.length + 120)
      if (!janela.includes("49")) continue

      achados += 1
      await criarAchado(
        ctx,
        {
          title: `SSTI confirmada no parâmetro ${nome} de ${url}`,
          severity: "HIGH",
          tool: "checks",
          cwe: "CWE-1336",
          url,
          asset: ctx.alvo,
          description: `O payload ${payload} foi refletido e avaliado (49) na resposta.`,
          evidence: `Payload: ${payload}\n\n${janela}`,
          reproduction: montarReproducao([
            `Envie o payload de template:\n   curl -s "${alvo}"`,
            `Confirme o payload ${payload} refletido junto do resultado 49.`,
            "Use apenas expressão aritmética inofensiva; não execute comando no servidor.",
          ]),
          remediation:
            "Não renderize entrada do usuário como template; use contexto seguro e escape adequado.",
          raw: { url, nome, payload },
        },
        trechoResposta(resposta)
      )
      break
    }
  }

  await registrarCoverage(
    ctx.scanId,
    "ssti",
    achados > 0 ? "tested" : "clean",
    `${candidatos.length} URL(s); ${achados} SSTI confirmada(s).`
  )
}
