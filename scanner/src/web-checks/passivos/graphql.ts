import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../../pipeline"
import { criarAchado, trechoResposta, type Buscar } from "../comum"

export async function checkGraphql(
  ctx: Contexto,
  home: string,
  buscar: Buscar
): Promise<void> {
  let origem: string

  try {
    origem = new URL(home).origin
  } catch {
    await registrarCoverage(ctx.scanId, "graphql", "skipped", "Home inválida.")
    return
  }

  const endpoints = ["/graphql", "/api/graphql", "/v1/graphql"].map(
    (caminho) => `${origem}${caminho}`
  )
  const corpo = JSON.stringify({ query: "{__schema{types{name}}}" })
  let encontrados = 0

  for (const endpoint of endpoints) {
    const resposta = await buscar(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: corpo,
    })
    if (!resposta || resposta.status !== 200 || !resposta.body.includes("__schema")) continue

    let tipos = 0

    try {
      const dado = JSON.parse(resposta.body) as {
        data?: { __schema?: { types?: unknown[] } }
      }
      tipos = dado.data?.__schema?.types?.length ?? 0
    } catch {
      tipos = (resposta.body.match(/"name"\s*:/g) ?? []).length
    }

    encontrados += 1
    await criarAchado(
      ctx,
      {
        title: `GraphQL introspection habilitada em ${endpoint}`,
        severity: "MEDIUM",
        tool: "checks",
        cwe: "CWE-200",
        url: endpoint,
        asset: ctx.alvo,
        description: `O endpoint expõe o schema completo${tipos > 0 ? ` (${tipos} tipo(s))` : ""}.`,
        evidence: resposta.body.slice(0, 1_500),
        reproduction: montarReproducao([
          `Consulte o schema:\n   curl -s -X POST -H "Content-Type: application/json" -d '{"query":"{__schema{types{name}}}"}' "${endpoint}"`,
          'Confirme a presença de "__schema" e a lista de tipos na resposta.',
        ]),
        remediation:
          "Desabilite introspecção em produção e aplique autenticação/autorização no endpoint GraphQL.",
        raw: { endpoint, tipos },
      },
      trechoResposta(resposta)
    )
  }

  await registrarCoverage(
    ctx.scanId,
    "graphql",
    "tested",
    `${endpoints.length} endpoint(s); ${encontrados} com introspecção.`
  )
}
