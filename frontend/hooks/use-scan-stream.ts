"use client"

import * as React from "react"

import { eventsUrl, scanChannel, type ScanEvent } from "@/lib/api"

/**
 * Assina o canal SSE do scan. Cada mensagem do worker vira um evento para a
 * tela; o chamador decide se atualiza a query ou só anexa ao feed.
 */
export function useScanStream(
  scanId: string | undefined,
  onEvent: (evento: Partial<ScanEvent> & { type?: string }) => void,
  ativo = true
): void {
  const callback = React.useRef(onEvent)
  callback.current = onEvent

  React.useEffect(() => {
    if (!scanId || !ativo) return

    const fonte = new EventSource(eventsUrl([scanChannel(scanId)]))

    fonte.onmessage = (mensagem) => {
      try {
        callback.current(JSON.parse(mensagem.data))
      } catch {
        // Mensagem fora do formato JSON: ignora (heartbeat já vem como ping).
      }
    }

    return () => fonte.close()
  }, [scanId, ativo])
}
