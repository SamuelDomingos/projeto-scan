/** Montagem única de reprodução: usada por pipeline, OSINT e checks web. */

export const AVISO_REPRODUCAO = "Atenção: execute apenas em alvo autorizado."
export const LIMITE_REPRODUCAO = 2_000

export function montarReproducao(passos: string[]): string {
  const corpo = passos
    .map((passo, indice) => `${indice + 1}. ${passo}`)
    .join("\n")
  return `${AVISO_REPRODUCAO}\n\n${corpo}`.slice(0, LIMITE_REPRODUCAO)
}
