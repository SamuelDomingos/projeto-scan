import { MAPA_TAGS_NUCLEI, TAGS_NUCLEI_ATIVAS, type Contexto } from "../contexto"

export type Passada = {
  rotulo: string
  tags?: string[]
  templates?: string[]
  lote: number
  maxUrls: number
  timeout: number
  severidade: string
}

/**
 * Tabuleiro de passadas: rápidas (misconfig/exposição/default-login) → CVE
 * crítico → CVE alto → ativas (só em aggressive).
 */
export function montarPassadas(ctx: Contexto): Passada[] {
  const ativas =
    (ctx.scan.intensity || "").toLowerCase() === "aggressive"
      ? TAGS_NUCLEI_ATIVAS
      : []

  // Passadas separadas: `cve` sozinho tem milhares de templates e não termina
  // junto de default-logins/exposure no mesmo lote. Asssim o achado rápido
  // (painel/setup/exposição) não é perdido esperando CVE.
  const passadas: Passada[] = [
    {
      rotulo: "rapidas",
      templates: [
        "http/misconfiguration/",
        "http/exposures/",
        "http/default-logins/",
      ],
      lote: 5,
      maxUrls: 10,
      timeout: 300_000,
      severidade: "critical,high,medium,low",
    },
    // CVE separado por severidade e com lote pequeno: medido no container,
    // 3 URLs com `-tags cve -severity critical` levam ~232s. Lote de 10 com
    // timeout de 150s era sempre morto no meio — achados apareciam numa
    // rodada e sumiam na seguinte. Lote de 3 cabe no orçamento de 300s.
    // Takeover de subdomínio e misconfig de DNS: templates próprios, leves.
    {
      rotulo: "takeover",
      templates: ["http/takeovers/", "dns/"],
      lote: 5,
      maxUrls: 10,
      timeout: 240_000,
      severidade: "critical,high,medium",
    },
    {
      rotulo: "cve-crit",
      tags: ["cve"],
      lote: 3,
      maxUrls: 6,
      timeout: 300_000,
      severidade: "critical",
    },
    {
      rotulo: "cve-high",
      tags: ["cve"],
      lote: 2,
      maxUrls: 4,
      timeout: 300_000,
      severidade: "high,medium",
    },
  ]
  if (ativas.length > 0) {
    passadas.push({
      rotulo: "ativas",
      tags: ativas,
      lote: 5,
      maxUrls: 10,
      timeout: 300_000,
      severidade: "critical,high,medium",
    })
  }

  return passadas
}

export function mapearTagsNuclei(tecnologias: Set<string>): string[] {
  const tags = new Set<string>()

  for (const tecnologia of tecnologias) {
    for (const mapa of MAPA_TAGS_NUCLEI) {
      if (tecnologia.includes(mapa.termo)) tags.add(mapa.tag)
    }
  }

  return [...tags].slice(0, 8)
}
