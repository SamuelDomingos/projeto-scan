"use client"

import type { FindingSeverity } from "@/lib/api"
import { cn } from "@/lib/utils"
import { SEVERITY_META, SEVERITY_ORDER } from "@/lib/scan"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function SeverityBreakdown({
  porSeveridade,
  total,
}: {
  porSeveridade: Record<FindingSeverity, number>
  total: number
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">Severidade</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {SEVERITY_ORDER.map((severidade) => {
          const quantidade = porSeveridade[severidade] ?? 0
          const proporcao = total > 0 ? (quantidade / total) * 100 : 0

          return (
            <div key={severidade} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className={SEVERITY_META[severidade].className}>
                  {SEVERITY_META[severidade].label}
                </span>
                <span className="font-mono text-[0.625rem] text-muted-foreground">
                  {quantidade}
                </span>
              </div>

              <div className="h-1 w-full bg-muted">
                <div
                  className={cn(
                    "h-full bg-current",
                    SEVERITY_META[severidade].className
                  )}
                  style={{ width: `${proporcao}%` }}
                />
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
