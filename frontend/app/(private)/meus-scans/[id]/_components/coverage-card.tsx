"use client"

import { ClipboardCheck } from "lucide-react"

import type { CoverageResult, ScanCoverage, ScanDetail } from "@/lib/api"
import { cn } from "@/lib/utils"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const RESULTADO_META: Record<
  CoverageResult,
  { label: string; hint: string; className: string }
> = {
  tested: {
    label: "Testado",
    hint: "técnica executada com resultado positivo",
    className: "text-primary",
  },
  clean: {
    label: "Limpo",
    hint: "executada sem achado nesta técnica",
    className: "text-emerald-600 dark:text-emerald-400",
  },
  skipped: {
    label: "Pulado",
    hint: "não executada; motivo registrado",
    className: "text-amber-600 dark:text-amber-400",
  },
}

const ORDEM: CoverageResult[] = ["tested", "clean", "skipped"]

/** Cobertura: o que foi testado, o que voltou limpo e o que foi pulado. */
export function CoverageCard({ scan }: { scan: ScanDetail }) {
  const cobertura = scan.coverage ?? []
  const grupos = new Map<CoverageResult, ScanCoverage[]>()

  for (const item of cobertura) {
    const lista = grupos.get(item.result) ?? []
    lista.push(item)
    grupos.set(item.result, lista)
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <ClipboardCheck className="size-4 text-primary" aria-hidden />
          Cobertura ({cobertura.length})
        </CardTitle>
        <CardDescription>
          Técnicas aplicadas contra o alvo. O motivo aparece quando uma etapa é
          pulada.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {cobertura.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum registro de cobertura ainda.
          </p>
        )}

        {ORDEM.map((resultado) => {
          const itens = grupos.get(resultado) ?? []
          if (itens.length === 0) return null
          const meta = RESULTADO_META[resultado]

          return (
            <div key={resultado} className="flex flex-col gap-2">
              <span className="flex items-baseline justify-between gap-2 border-b border-border pb-1">
                <span
                  className={cn(
                    "font-mono text-[0.5625rem] tracking-[0.15em] uppercase",
                    meta.className
                  )}
                >
                  {meta.label} ({itens.length})
                </span>
                <span className="text-[0.625rem] text-muted-foreground">
                  {meta.hint}
                </span>
              </span>

              <ul className="flex flex-col gap-1.5">
                {itens.map((item) => (
                  <li key={item.id} className="flex flex-col gap-0.5">
                    <code className="font-mono text-[0.6875rem]">
                      {item.technique}
                    </code>

                    {resultado === "skipped" && item.reason && (
                      <span className="text-[0.6875rem] leading-relaxed text-muted-foreground">
                        {item.reason}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
