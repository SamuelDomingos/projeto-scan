/**
 * Impressão digital estável de um achado, usada para comparar scans do mesmo
 * domínio. Normaliza host, URL e contagens para o mesmo problema em scans
 * diferentes (ou com portas/valores diferentes) virar uma chave só.
 *
 * Achados do agente autônomo têm título livre (a IA escreve de novo a cada
 * rodada: "SQL Injection em cat.php (id)" x "SQL Injection em cat.php via
 * parâmetro id"). Para eles a chave é CWE + host/caminho: mesma falha no mesmo
 * lugar continua "já conhecida" mesmo com título reescrito.
 */
export function chaveAchado(achado: {
  tool: string
  title: string
  cwe?: string | null
  url?: string | null
}): string {
  const cwe = (achado.cwe ?? "").trim().toUpperCase()

  if (achado.tool === "agente-ia") {
    return ["agente-ia", cwe || "sem-cwe", caminhoDoUrl(achado.url)].join("|")
  }

  return [
    achado.tool,
    achado.title
      .replace(/https?:\/\/[^\s]+/gi, "<url>")
      .replace(/\s+em\s+(?:www\.)?[a-z0-9.-]+/gi, " em <host>")
      .replace(/\b\d+\b/g, "#")
      .toLowerCase()
      .trim(),
    cwe,
  ].join("|")
}

/** Host + caminho do achado, sem query — o parâmetro é volátil entre rodadas. */
function caminhoDoUrl(url?: string | null): string {
  if (!url) return ""
  try {
    const alvo = new URL(url)
    const caminho = alvo.pathname.replace(/\/+$/, "") || "/"
    return `${alvo.hostname.toLowerCase()}${caminho}`
  } catch {
    return url.toLowerCase().replace(/[?#].*$/, "").replace(/\b\d+\b/g, "#")
  }
}
