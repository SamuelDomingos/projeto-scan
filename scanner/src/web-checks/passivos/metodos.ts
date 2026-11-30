import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../../pipeline"
import { criarAchado, trechoResposta, type Buscar } from "../comum"

export async function checkMetodos(
  ctx: Contexto,
  home: string,
  buscar: Buscar
): Promise<void> {
  await buscar(home, { method: "OPTIONS" })

  const trace = await buscar(home, { method: "TRACE" })
  const eco =
    trace !== null &&
    trace.status === 200 &&
    /TRACE\s+\S+/i.test(trace.body)

  if (trace && eco) {
    await criarAchado(
      ctx,
      {
        title: `Método HTTP TRACE habilitado em ${home}`,
        severity: "MEDIUM",
        tool: "checks",
        cwe: "CWE-693",
        url: home,
        asset: ctx.alvo,
        description: "O servidor responde a TRACE ecoando a requisição, expondo histórico de cabeçalhos.",
        evidence: `HTTP ${trace.status}\n${trace.body.slice(0, 800)}`,
        reproduction: montarReproducao([
          `Envie um TRACE:\n   curl -s -i -X TRACE "${home}"`,
          "Confirme status 200 e o eco da própria requisição no corpo.",
        ]),
        remediation: "Desabilite TRACE no servidor web e mantenha apenas métodos necessários.",
        raw: { status: trace.status },
      },
      trechoResposta(trace)
    )
    await registrarCoverage(ctx.scanId, "http-methods", "tested", "TRACE habilitado.")
    return
  }

  await registrarCoverage(
    ctx.scanId,
    "http-methods",
    "tested",
    trace ? `TRACE respondeu ${trace.status}; sem eco.` : "TRACE sem resposta."
  )
}
