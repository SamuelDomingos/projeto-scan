import { SEVERIDADES, type Severidade } from "../contexto"
import type { FindingInput } from "../../db"
import { montarReproducao } from "../../repro"

export type NucleiResultado = {
  "template-id"?: string
  "matched-at"?: string
  host?: string
  "matcher-name"?: string
  "curl-command"?: string
  info?: {
    name?: string
    severity?: string
    description?: string
    remediation?: string
    classification?: { "cve-id"?: string[]; "cwe-id"?: string[] }
  }
}

export function converterNuclei(linha: string, alvo: string): FindingInput | null {
  let dado: NucleiResultado
  try {
    dado = JSON.parse(linha) as NucleiResultado
  } catch {
    return null
  }

  const severidadeBruta = (dado.info?.severity ?? "info").toUpperCase()
  const severidade = (SEVERIDADES as readonly string[]).includes(severidadeBruta)
    ? (severidadeBruta as Severidade)
    : "INFO"

  const cwe = dado.info?.classification?.["cwe-id"]?.[0]
  const curlCommand = dado["curl-command"]?.trim()
  const matchedAt = dado["matched-at"] ?? null
  const templateId = dado["template-id"] ?? "template desconhecido"

  return {
    title: dado.info?.name ?? dado["template-id"] ?? "Achado do nuclei",
    severity: severidade,
    tool: "nuclei",
    cwe: cwe ?? null,
    url: matchedAt,
    asset: dado.host ?? alvo,
    description: dado.info?.description ?? null,
    evidence: curlCommand ?? matchedAt ?? null,
    reproduction: montarReproducao([
      curlCommand
        ? `Requisição do template nuclei (matched-at: ${matchedAt ?? alvo}):\n   ${curlCommand}`
        : `Requisição de verificação:\n   curl -i "${matchedAt ?? alvo}"`,
      `Confirme o template "${templateId}" em ${matchedAt ?? alvo} e compare a resposta com o esperado pelo nuclei.`,
    ]),
    remediation: dado.info?.remediation ?? null,
    raw: dado,
  }
}
