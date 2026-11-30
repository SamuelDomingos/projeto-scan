"use client"

import type { ScanStatus } from "@/lib/api"
import { STATUS_META } from "@/lib/scan"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function StatusBreakdown({
  porStatus,
}: {
  porStatus: Record<ScanStatus, number>
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">Status dos scans</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-2 text-xs">
        {(Object.keys(STATUS_META) as ScanStatus[]).map((status) => (
          <div key={status} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <span
                className={`size-1.5 rounded-full ${STATUS_META[status].dot}`}
                aria-hidden
              />
              {STATUS_META[status].label}
            </span>
            <span className="font-mono text-[0.625rem] text-muted-foreground">
              {porStatus[status] ?? 0}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
