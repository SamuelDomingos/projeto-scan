export const TIME_OSINT = 15_000
export const TIME_AUXILIAR = 8_000

export function limitar<T>(itens: T[], maximo: number): T[] {
  return itens.slice(0, Math.max(0, maximo))
}
