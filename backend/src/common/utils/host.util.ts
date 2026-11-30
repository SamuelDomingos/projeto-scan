/**
 * Normaliza o hostname usado como identidade do domínio: minúsculo, sem ponto
 * final e sem o prefixo `www.`, para agrupar apex e www no mesmo registro
 * (mesmas rotas, mesmo dono). Só remove um `www.` inicial — subdomínios como
 * `sso.uece.br` continuam sendo domínios distintos de `uece.br`.
 *
 * O alvo do scan não passa por aqui: o hostname digitado é o que é testado.
 */
export function normalizarDominio(hostname: string): string {
  const limpo = hostname.trim().toLowerCase().replace(/\.$/, "")
  return limpo.replace(/^www\./, "")
}
