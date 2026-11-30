import type { FindingInput } from "../../db"
import { registrarCoverage } from "../../graph"
import { urlEmEscopo } from "../../guard"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../../pipeline"
import { criarAchado, limitar, trechoResposta, type Buscar } from "../comum"

const MAX_CORS = 3

export async function checkCors(
  ctx: Contexto,
  home: string,
  buscar: Buscar
): Promise<void> {
  const origens = [...new Set([home, ...[...ctx.urls].filter((url) => urlEmEscopo(url, ctx))])]
  const alvos = limitar(origens, MAX_CORS)
  let achados = 0

  for (const url of alvos) {
    const resposta = await buscar(url, {
      headers: { origin: "https://evil.example" },
      seguirRedirect: true,
    })
    if (!resposta) continue

    const acao = (resposta.headers["access-control-allow-origin"] ?? "").trim()
    const credenciais =
      (resposta.headers["access-control-allow-credentials"] ?? "").toLowerCase() === "true"

    let severidade: FindingInput["severity"] | null = null
    let titulo = ""

    if (acao.includes("evil.example")) {
      severidade = "HIGH"
      titulo = `CORS reflete origem arbitrária em ${url}`
    } else if (acao === "*" && credenciais) {
      severidade = "CRITICAL"
      titulo = `CORS curinga com credenciais em ${url}`
    } else if (acao === "*") {
      severidade = "MEDIUM"
      titulo = `CORS com origem curinga em ${url}`
    }

    if (!severidade) continue

    achados += 1
    await criarAchado(
      ctx,
      {
        title: titulo,
        severity: severidade,
        tool: "checks",
        cwe: "CWE-942",
        url,
        asset: ctx.alvo,
        description:
          "A política CORS aceita origem controlada pelo atacante. Com cookies de sessão, isso permite leitura cross-origin.",
        evidence: `Access-Control-Allow-Origin: ${acao || "(ausente)"}\nAccess-Control-Allow-Credentials: ${String(credenciais)}`,
        reproduction: montarReproducao([
          `Envie a origem de teste:\n   curl -s -i -H "Origin: https://evil.example" "${url}"`,
          "Confira Access-Control-Allow-Origin refletindo evil.example ou curinga.",
          "Valide impacto em sessão autenticada apenas com conta de teste autorizada.",
        ]),
        remediation:
          "Use allowlist explícita de origens e nunca combine Access-Control-Allow-Origin: * com credenciais.",
        raw: { acao, credenciais },
      },
      trechoResposta(resposta)
    )
  }

  await registrarCoverage(
    ctx.scanId,
    "cors",
    "tested",
    `${alvos.length} URL(s) testadas; ${achados} com política permissiva.`
  )
}
