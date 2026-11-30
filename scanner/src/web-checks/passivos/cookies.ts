import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import type { RespostaHttp } from "../../http"
import type { Contexto } from "../../pipeline"
import { criarAchado } from "../comum"

export async function checkCookies(
  ctx: Contexto,
  home: string,
  resposta: RespostaHttp | null
): Promise<void> {
  if (!resposta) {
    await registrarCoverage(ctx.scanId, "cookies", "skipped", "Home não respondeu.")
    return
  }

  if (resposta.setCookie.length === 0) {
    await registrarCoverage(ctx.scanId, "cookies", "clean", "Nenhum Set-Cookie na home.")
    return
  }

  const problemas: string[] = []

  for (const cookie of resposta.setCookie) {
    const nome = cookie.split("=")[0]?.trim() || "cookie"
    const atributos = cookie.toLowerCase().split(";").slice(1).join(";")
    const faltando: string[] = []
    if (!atributos.includes("secure")) faltando.push("Secure")
    if (!atributos.includes("httponly")) faltando.push("HttpOnly")
    if (!atributos.includes("samesite")) faltando.push("SameSite")
    if (faltando.length > 0) problemas.push(`${nome}: falta ${faltando.join(", ")}`)
  }

  if (problemas.length === 0) {
    await registrarCoverage(ctx.scanId, "cookies", "clean", "Cookies com atributos de proteção.")
    return
  }

  await criarAchado(
    ctx,
    {
      title: `Cookies sem atributos de proteção em ${ctx.alvo}`,
      severity: "LOW",
      tool: "checks",
      cwe: "CWE-614",
      url: home,
      asset: ctx.alvo,
      description: `Cookies emitidos sem Secure/HttpOnly/SameSite: ${problemas.join("; ")}.`,
      evidence: resposta.setCookie.join("\n"),
      reproduction: montarReproducao([
        `Veja os cookies emitidos:\n   curl -sI "${home}"`,
        "Procure por Set-Cookie sem Secure, HttpOnly ou SameSite.",
        "Valide o impacto em sessão autenticada somente com conta de teste autorizada.",
      ]),
      remediation:
        "Marque cookies de sessão com Secure, HttpOnly e SameSite restritivo.",
      raw: { problemas },
    },
    `Set-Cookie:\n${resposta.setCookie.join("\n")}`
  )

  await registrarCoverage(
    ctx.scanId,
    "cookies",
    "tested",
    `${problemas.length} cookie(s) com atributo ausente.`
  )
}
