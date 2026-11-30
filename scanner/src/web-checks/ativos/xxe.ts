import { registrarCoverage } from "../../graph"
import { urlEmEscopo } from "../../guard"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../../pipeline"
import { criarAchado, trechoResposta, type Buscar } from "../comum"

const MAX_XXE = 2

export async function checkXxe(ctx: Contexto, buscar: Buscar): Promise<void> {
  const candidatos = [...ctx.urls]
    .filter(
      (url) =>
        urlEmEscopo(url, ctx) &&
        /xml|soap|wsdl|asmx|rss|feed/i.test(url)
    )
    .slice(0, MAX_XXE)

  if (candidatos.length === 0) {
    await registrarCoverage(ctx.scanId, "xxe", "skipped", "sem endpoint XML")
    return
  }

  const corpo =
    '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "http://127.0.0.1:1">]><foo>&xxe;</foo>'
  const erroXml =
    /failed to load external entity|could not resolve|connection refused|no route to host|unable to resolve/i
  let achados = 0

  for (const url of candidatos) {
    const resposta = await buscar(url, {
      method: "POST",
      headers: { "content-type": "application/xml" },
      body: corpo,
    })
    if (!resposta || !erroXml.test(resposta.body)) continue

    achados += 1
    await criarAchado(
      ctx,
      {
        title: `Possível XXE em ${url}`,
        severity: "MEDIUM",
        tool: "checks",
        cwe: "CWE-611",
        url,
        asset: ctx.alvo,
        description:
          "O endpoint respondeu com erro de resolução da entidade externa, indicando parser XML sem bloqueio de DTD.",
        evidence: resposta.body.slice(0, 1_200),
        reproduction: montarReproducao([
          `Envie o XML com entidade externa:\n   curl -s -i -X POST -H "Content-Type: application/xml" --data '${corpo}' "${url}"`,
          "Confirme a mensagem de erro de resolução da entidade (sem callback real).",
        ]),
        remediation:
          "Desabilite DTD/entidades externas no parser XML e valide o XML contra schema rígido.",
        raw: { url },
      },
      trechoResposta(resposta)
    )
  }

  await registrarCoverage(
    ctx.scanId,
    "xxe",
    achados > 0 ? "tested" : "clean",
    `${candidatos.length} endpoint(s) XML; ${achados} indício(s).`
  )
}
