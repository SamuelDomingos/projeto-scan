// ---------------------------------------------------------------------------
// Utilidades de saída
// ---------------------------------------------------------------------------

export function calcularScore(severidades: Record<string, number>): number {
  const penalidade =
    (severidades.CRITICAL ?? 0) * 25 +
    (severidades.HIGH ?? 0) * 10 +
    (severidades.MEDIUM ?? 0) * 4 +
    (severidades.LOW ?? 0) * 1

  return Math.max(0, Math.min(100, 100 - penalidade))
}
