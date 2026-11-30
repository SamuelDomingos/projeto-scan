import Redis from "ioredis"

import { redis as redisConfig } from "./config"
import { inserirEvento } from "./db"

/** Publica no canal SSE que o backend assina (`scan:<id>:events`). */
const publisher = new Redis({ ...redisConfig, maxRetriesPerRequest: null })

export function canalDoScan(scanId: string): string {
  return `scan:${scanId}:events`
}

export type EventoVarredura = {
  type: string
  step?: string | null
  message: string
  severity?: string | null
  metadata?: unknown
}

/** Grava no banco (histórico) e publica ao vivo para a tela. */
export async function emitirEvento(
  scanId: string,
  evento: EventoVarredura
): Promise<void> {
  const { id, createdAt } = await inserirEvento({
    scanId,
    type: evento.type,
    step: evento.step ?? null,
    message: evento.message,
    severity: evento.severity ?? null,
    metadata: evento.metadata,
  })

  await publisher.publish(
    canalDoScan(scanId),
    JSON.stringify({
      id,
      type: evento.type,
      step: evento.step ?? null,
      message: evento.message,
      severity: evento.severity ?? null,
      metadata: evento.metadata ?? null,
      createdAt,
    })
  )
}

export async function fecharEditor(): Promise<void> {
  await publisher.quit()
}

export { publisher }
