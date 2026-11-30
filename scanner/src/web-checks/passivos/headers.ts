import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import type { RespostaHttp } from "../../http"
import type { Contexto } from "../../pipeline"
import { criarAchado, trechoResposta } from "../comum"

const CABECALHOS_SEGURANCA = [
  "content-security-policy",
  "strict-transport-security",
  "x-frame-options",
  "referrer-policy",
  "x-content-type-options",
  "permissions-policy",
]

export async function checkHeaders(
  ctx: Contexto,
  home: string,
  resposta: RespostaHttp | null
): Promise<void> {
  if (!resposta) {
    await registrarCoverage(ctx.scanId, "headers", "skipped", "Home não respondeu.")
    return
  }

  const ausentes = CABECALHOS_SEGURANCA.filter((nome) => !resposta.headers[nome])

  if (ausentes.length === 0) {
    await registrarCoverage(ctx.scanId, "headers", "clean", "Todos os cabeçalhos presentes.")
    return
  }

  const observados = CABECALHOS_SEGURANCA.map(
    (nome) => `${nome}: ${resposta.headers[nome] ?? "(ausente)"}`
  ).join("\n")

  await criarAchado(
    ctx,
    {
      title: `Cabeçalhos de segurança ausentes em ${ctx.alvo}`,
      severity: "LOW",
      tool: "checks",
      cwe: "CWE-693",
      url: home,
      asset: ctx.alvo,
      description: `Faltam cabeçalhos de proteção no navegador: ${ausentes.join(", ")}.`,
      evidence: observados,
      reproduction: montarReproducao([
        `Inspecione os cabeçalhos da home:\n   curl -sI "${home}"`,
        `Confirme a ausência de: ${ausentes.join(", ")}.`,
        "Compare com a política de segurança esperada para o site.",
      ]),
      remediation:
        "Defina CSP, HSTS, X-Frame-Options/frame-ancestors, Referrer-Policy, X-Content-Type-Options e Permissions-Policy no servidor.",
      raw: { ausentes, headers: resposta.headers },
    },
    trechoResposta(resposta)
  )

  await registrarCoverage(
    ctx.scanId,
    "headers",
    "tested",
    `${ausentes.length} cabeçalho(s) ausente(s).`
  )
}
