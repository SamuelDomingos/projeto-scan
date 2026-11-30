import { cn } from "@/lib/utils"
import { progressoDoScan, STATUS_META } from "@/lib/scan"
import type { Scan } from "@/lib/api"

/** Barra de progresso com o que está acontecendo agora. */
export function ScanProgress({
  scan,
  className,
}: {
  scan: Pick<Scan, "status" | "stats" | "profile">
  className?: string
}) {
  const valor = progressoDoScan(scan)
  const meta = STATUS_META[scan.status]

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between gap-3">
        <span className={cn("font-mono text-[0.625rem] tracking-[0.15em] uppercase", meta.text)}>
          {meta.hint}
        </span>
        <span className="font-mono text-[0.625rem] text-muted-foreground">
          {scan.status === "RUNNING" || scan.status === "QUEUED" ? `${valor}%` : meta.label}
        </span>
      </div>

      <div
        className="h-1 w-full overflow-hidden bg-muted"
        role="progressbar"
        aria-valuenow={valor}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progresso do scan: ${valor}%`}
      >
        <div
          className={cn(
            "h-full transition-[width] duration-700",
            scan.status === "FAILED"
              ? "bg-destructive"
              : scan.status === "CANCELLED"
                ? "bg-muted-foreground"
                : scan.status === "COMPLETED"
                  ? "bg-emerald-500"
                  : "bg-primary"
          )}
          style={{ width: `${valor}%` }}
        />
      </div>
    </div>
  )
}
