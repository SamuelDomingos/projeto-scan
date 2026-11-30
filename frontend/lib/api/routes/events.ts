/** URL same-origin do stream SSE (o proxy `/api` repassa para o backend). */
export function eventsUrl(channels: string[]): string {
  const lista = encodeURIComponent(channels.join(","))
  return `/api/v1/events?channels=${lista}`
}

/** Canal de eventos de um scan (`scan:<id>:events`). */
export function scanChannel(scanId: string): string {
  return `scan:${scanId}:events`
}
