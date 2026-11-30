import { gravarFinding } from "../../ai-steps"
import { montarReproducao } from "../../repro"
import type { Contexto } from "../contexto"

export type Segredo = {
  tipo: string
  severidade: "CRITICAL" | "HIGH" | "MEDIUM"
  cwe: string
  valor: string
  script: string
}

const PADROES_SEGREDO: Array<{
  tipo: string
  severidade: "CRITICAL" | "HIGH" | "MEDIUM"
  cwe: string
  regex: RegExp
  exigeSupabase?: boolean
}> = [
  { tipo: "Chave privada", severidade: "CRITICAL", cwe: "CWE-798", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { tipo: "AWS Access Key", severidade: "HIGH", cwe: "CWE-798", regex: /AKIA[0-9A-Z]{16}/g },
  { tipo: "Google API key", severidade: "MEDIUM", cwe: "CWE-798", regex: /AIza[0-9A-Za-z_-]{35}/g },
  { tipo: "JWT exposto (possível chave anon Supabase)", severidade: "MEDIUM", cwe: "CWE-798", regex: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, exigeSupabase: true },
]

function papelDoJwt(valor: string): string | null {
  try {
    const parte = valor.split(".")[1] ?? ""
    const json = JSON.parse(
      Buffer.from(parte.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")
    )
    return typeof json.role === "string" ? json.role : null
  } catch {
    return null
  }
}

/** Varre o bundle por padrões de segredo; deduplica por tipo+valor no mapa. */
export function coletarSegredos(
  corpo: string,
  script: string,
  temSupabase: boolean,
  segredos: Map<string, Segredo>
): void {
  for (const padrao of PADROES_SEGREDO) {
    if (padrao.exigeSupabase && !temSupabase) continue
    padrao.regex.lastIndex = 0
    let achado: RegExpExecArray | null
    while ((achado = padrao.regex.exec(corpo)) !== null) {
      const valor = achado[0]
      const chave = `${padrao.tipo}|${valor.slice(0, 24)}`
      if (!segredos.has(chave)) {
        const papel = padrao.tipo.startsWith("JWT") ? papelDoJwt(valor) : null
        const privilegiada = papel === "service_role"
        segredos.set(chave, {
          tipo: privilegiada
            ? "Chave service_role do Supabase (privilegiada)"
            : padrao.tipo,
          severidade: privilegiada ? "CRITICAL" : padrao.severidade,
          cwe: padrao.cwe,
          valor,
          script,
        })
      }
      if (segredos.size >= 12) break
    }
  }
}

/** Grava um finding por segredo único (valor mascarado na evidência). */
export async function publicarSegredos(
  ctx: Contexto,
  segredos: Map<string, Segredo>
): Promise<number> {
  let segredosPublicados = 0

  for (const segredo of segredos.values()) {
    const mascarado = `${segredo.valor.slice(0, 12)}…(${segredo.valor.length} chars)`
    const findingId = await gravarFinding(ctx, {
      title: `${segredo.tipo} exposta em ${new URL(segredo.script).host}`,
      severity: segredo.severidade,
      tool: "js-secrets",
      cwe: segredo.cwe,
      url: segredo.script,
      asset: new URL(segredo.script).hostname,
      description:
        "Credencial/chave encontrada no bundle JavaScript servido publicamente. Se for chave anon de Supabase/Firebase, verifique as regras de acesso (RLS) das tabelas.",
      evidence: `script: ${segredo.script}\nvalor (mascarado): ${mascarado}`,
      reproduction: montarReproducao([
        `Abra ${segredo.script} e procure o valor começar com "${segredo.valor.slice(0, 8)}".`,
        "Confirme se a chave é pública por design (anon) ou privilegiada (service_role).",
        "Para chave anon, teste apenas leitura com limit=1 nas tabelas públicas, em conta autorizada.",
      ]),
      remediation:
        "Não embuta segredos privilegiados no bundle; use chave anon com RLS restritiva e rotacione o que vazou.",
      raw: { tipo: segredo.tipo, script: segredo.script },
    })
    if (findingId) ctx.stats.achados += 1
    if (findingId) segredosPublicados += 1
  }

  return segredosPublicados
}
