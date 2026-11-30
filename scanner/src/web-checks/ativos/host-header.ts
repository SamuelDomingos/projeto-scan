import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../../pipeline"
import { criarAchado, trechoResposta, type Buscar } from "../comum"

export async function checkHostHeader(
  ctx: Contexto,
  home: string,
  buscar: Buscar
): Promise<void> {
  const resposta = await buscar(home, {
    seguirRedirect: false,
    headers: {
      "x-forwarded-host": "evil.example",
      "x-host": "evil.example",
    },
  })

  if (!resposta) {
    await registrarCoverage(ctx.scanId, "host-header", "skipped", "Home não respondeu.")
    return
  }

  const refletiu =
    resposta.body.includes("evil.example") ||
    (resposta.headers.location ?? "").includes("evil.example")

  if (!refletiu) {
    await registrarCoverage(ctx.scanId, "host-header", "clean", "Host headers não refletidos.")
    return
  }

  await criarAchado(
    ctx,
    {
      title: `Host header injection em ${home}`,
      severity: "MEDIUM",
      tool: "checks",
      cwe: "CWE-644",
      url: home,
      asset: ctx.alvo,
      description: "O valor de X-Forwarded-Host/X-Host aparece na resposta, permitindo envenenar links e cache.",
      evidence: `X-Forwarded-Host: evil.example\nX-Host: evil.example\n\n${resposta.body.slice(0, 800)}`,
      reproduction: montarReproducao([
        `Envie os cabeçalhos de host:\n   curl -s -i -H "X-Forwarded-Host: evil.example" -H "X-Host: evil.example" "${home}"`,
        "Confirme evil.example refletido no corpo ou em Location.",
      ]),
      remediation:
        "Ignore Host/X-Forwarded-Host não confiáveis e gere URLs absolutas a partir de configuração fixa.",
      raw: { home },
    },
    trechoResposta(resposta)
  )
  await registrarCoverage(ctx.scanId, "host-header", "tested", "Valor de host refletido.")
}
