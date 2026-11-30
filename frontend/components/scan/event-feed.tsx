"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { formatUtc } from "@/lib/scan"
import type { ScanEvent } from "@/lib/api"

/**
 * Fluxo ao vivo de eventos do worker. Cada linha mostra quando (UTC), qual
 * passo e o que aconteceu — a resposta de "o que está acontecendo agora".
 *
 * O auto-scroll é interno (lista), nunca na página: `scrollIntoView` movia o
 * documento inteiro a cada evento e deixava a tela "pulando".
 */
export function EventFeed({
  events,
  aoVivo,
  className,
}: {
  events: ScanEvent[]
  aoVivo?: boolean
  className?: string
}) {
  const listaRef = React.useRef<HTMLDivElement>(null)
  const [seguir, setSeguir] = React.useState(true)

  React.useEffect(() => {
    const elemento = listaRef.current
    if (!elemento || !seguir) return
    elemento.scrollTop = elemento.scrollHeight
  }, [events.length, seguir])

  const aoRolar = () => {
    const elemento = listaRef.current
    if (!elemento) return

    const pertoDoFim =
      elemento.scrollHeight - elemento.scrollTop - elemento.clientHeight < 48
    setSeguir(pertoDoFim)
  }

  if (events.length === 0) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        Nenhum evento ainda. O worker publica cada etapa aqui.
      </p>
    )
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {aoVivo && (
        <span className="flex items-center gap-2 font-mono text-[0.625rem] tracking-[0.15em] text-primary uppercase">
          <span className="size-1.5 animate-pulse rounded-full bg-primary" aria-hidden />
          ao vivo
        </span>
      )}

      <div
        ref={listaRef}
        onScroll={aoRolar}
        className="h-80 overflow-y-auto overscroll-contain border border-border"
      >
        <ol className="flex flex-col divide-y divide-border">
          {events.map((evento) => (
            <li
              key={evento.id}
              className="grid grid-cols-[auto_auto_1fr] items-start gap-2 px-3 py-2 text-xs"
            >
              <time
                dateTime={evento.createdAt}
                className="font-mono text-[0.625rem] whitespace-nowrap text-muted-foreground"
              >
                {formatUtc(evento.createdAt)}
              </time>

              <code className="bg-muted px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground">
                {evento.step ?? evento.type}
              </code>

              <span
                className={cn(
                  "break-words",
                  evento.severity === "error" && "text-destructive",
                  evento.severity === "warn" && "text-amber-600 dark:text-amber-400"
                )}
              >
                {evento.message}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {!seguir && (
        <button
          type="button"
          onClick={() => {
            setSeguir(true)
            const elemento = listaRef.current
            if (elemento) elemento.scrollTop = elemento.scrollHeight
          }}
          className="w-fit font-mono text-[0.625rem] tracking-[0.15em] text-primary uppercase underline underline-offset-4"
        >
          ir para o fim
        </button>
      )}
    </div>
  )
}
