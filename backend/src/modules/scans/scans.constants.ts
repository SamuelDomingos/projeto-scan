/** Nome da fila BullMQ de scans (producer no backend, consumer no scanner). */
export const FILA_SCANS = "scans"

/** Canal Redis pub/sub dos eventos de um scan (alimenta o stream SSE). */
export function canalScan(scanId: string): string {
  return `scan:${scanId}:events`
}
