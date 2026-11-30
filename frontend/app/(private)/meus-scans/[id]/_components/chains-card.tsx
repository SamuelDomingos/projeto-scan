"use client"

import { ArrowRight, GitBranch } from "lucide-react"

import type { ScanDetail } from "@/lib/api"
import { SEVERITY_META } from "@/lib/scan"
import { cn } from "@/lib/utils"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

/** Cadeias entre achados: A habilita B, com a razão registrada. */
export function ChainsCard({ scan }: { scan: ScanDetail }) {
  const links = scan.findingLinks ?? []

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <GitBranch className="size-4 text-primary" aria-hidden />
          Cadeias ({links.length})
        </CardTitle>
        <CardDescription>
          Achados que se conectam: um abre caminho para o outro.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {links.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma cadeia registrada neste scan.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {links.map((link) => {
              const destino = SEVERITY_META[link.toFinding.severity]

              return (
                <li key={link.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                  <span className="flex flex-wrap items-center gap-1.5 text-sm">
                    <span className="font-medium">{link.fromFinding.title}</span>
                    <ArrowRight
                      className="size-3 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                    <span className={cn("font-medium", destino.className)}>
                      {link.toFinding.title}
                    </span>
                  </span>

                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <code
                      className={cn(
                        "font-mono text-[0.5625rem] tracking-[0.15em] uppercase",
                        destino.className
                      )}
                    >
                      {link.relation}
                    </code>
                    <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
                      destino {destino.label}
                    </span>
                  </span>

                  {link.rationale && (
                    <p className="text-[0.6875rem] leading-relaxed text-muted-foreground">
                      {link.rationale}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
