import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/** Cabeçalho interno de página: título, contexto e ações. */
export function PageHeader({
  eyebrow,
  titulo,
  descricao,
  acoes,
  className,
}: {
  eyebrow?: string
  titulo: string
  descricao?: string
  acoes?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 border-b border-border pb-6 md:flex-row md:items-end md:justify-between",
        className
      )}
    >
      <div className="flex flex-col gap-1.5">
        {eyebrow && (
          <span className="font-mono text-[0.625rem] tracking-[0.2em] text-primary uppercase">
            {eyebrow}
          </span>
        )}
        <h1 className="font-heading text-2xl font-semibold tracking-wider uppercase">
          {titulo}
        </h1>
        {descricao && (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {descricao}
          </p>
        )}
      </div>

      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  )
}
