"use client"

import { AlertTriangle } from "lucide-react"

import type { ScanIntensity } from "@/lib/api"
import { INTENSITY_META } from "@/lib/scan"
import { cn } from "@/lib/utils"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { INTENSIDADES } from "../_schemas/novo-scan.schema"

/** Intensidade: quanto esforço o worker aplica contra o alvo. */
export function IntensityPicker({
  valor,
  onSelecionar,
  erro,
}: {
  valor: ScanIntensity
  onSelecionar: (intensidade: ScanIntensity) => void
  erro?: string
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Intensidade</CardTitle>
      </CardHeader>

      <CardContent className="grid gap-3 sm:grid-cols-3">
        {INTENSIDADES.map((chave) => {
          const meta = INTENSITY_META[chave]
          const selecionado = valor === chave
          const risco = chave === "aggressive"

          return (
            <button
              key={chave}
              type="button"
              onClick={() => onSelecionar(chave)}
              className={cn(
                "flex flex-col gap-2 border p-4 text-left transition-colors",
                selecionado && risco
                  ? "border-destructive bg-destructive/5"
                  : selecionado
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/40 hover:bg-muted/40"
              )}
              aria-pressed={selecionado}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-heading text-sm font-semibold tracking-wider uppercase">
                  {meta.label}
                </span>
                <span
                  className={cn(
                    "font-mono text-[0.5625rem] tracking-[0.15em] uppercase",
                    risco ? "text-destructive" : "text-muted-foreground"
                  )}
                >
                  {chave}
                </span>
              </span>

              <span className="text-xs leading-relaxed text-muted-foreground">
                {meta.description}
              </span>

              {meta.ferramentasExtras.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {meta.ferramentasExtras.map((extra) => (
                    <code
                      key={extra}
                      className="bg-destructive/10 px-1.5 py-0.5 font-mono text-[0.625rem] text-destructive"
                    >
                      {extra}
                    </code>
                  ))}
                </span>
              )}

              {risco && (
                <span className="flex items-start gap-1.5 border-t border-destructive/30 pt-2 text-[0.6875rem] leading-relaxed text-destructive">
                  <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
                  {meta.aviso}
                </span>
              )}
            </button>
          )
        })}

        {erro && (
          <p className="text-sm text-destructive sm:col-span-3">{erro}</p>
        )}
      </CardContent>
    </Card>
  )
}
