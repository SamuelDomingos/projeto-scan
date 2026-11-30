"use client"

import { Crosshair, Radar } from "lucide-react"

import type { ScanType } from "@/lib/api"
import { cn } from "@/lib/utils"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const TIPOS: {
  value: ScanType
  label: string
  description: string
  icon: typeof Radar
}[] = [
  {
    value: "both",
    label: "Reconhecimento + exploração",
    description:
      "Descobre subdomínios, hosts e portas e depois testa o que encontrar.",
    icon: Radar,
  },
  {
    value: "active",
    label: "Completa (agressiva)",
    description:
      "Cadeia inteira: reconhecimento, superfície, nuclei e DAST. Sempre em intensidade agressiva, com autorização de exploração.",
    icon: Crosshair,
  },
]

/** Tipo do scan: reconhecimento + exploração ou reconhecimento completo. */
export function ScanTypePicker({
  valor,
  onSelecionar,
}: {
  valor: ScanType
  onSelecionar: (tipo: ScanType) => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tipo</CardTitle>
      </CardHeader>

      <CardContent className="grid gap-3 sm:grid-cols-2">
        {TIPOS.map((tipo) => {
          const selecionado = valor === tipo.value
          const risco = tipo.value === "active"
          const Icone = tipo.icon

          return (
            <button
              key={tipo.value}
              type="button"
              onClick={() => onSelecionar(tipo.value)}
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
                <span className="flex items-center gap-2 font-heading text-sm font-semibold tracking-wider uppercase">
                  <Icone
                    className={cn(
                      "size-4",
                      risco ? "text-destructive" : "text-primary"
                    )}
                    aria-hidden
                  />
                  {tipo.label}
                </span>
                <span
                  className={cn(
                    "font-mono text-[0.5625rem] tracking-[0.15em] uppercase",
                    risco ? "text-destructive" : "text-muted-foreground"
                  )}
                >
                  {tipo.value}
                </span>
              </span>

              <span className="text-xs leading-relaxed text-muted-foreground">
                {tipo.description}
              </span>
            </button>
          )
        })}
      </CardContent>
    </Card>
  )
}
