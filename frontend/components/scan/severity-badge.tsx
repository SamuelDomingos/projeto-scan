import { cn } from "@/lib/utils"
import { SEVERITY_META, SEVERITY_ORDER } from "@/lib/scan"
import type { FindingSeverity, SeverityCounts } from "@/lib/api"

export function SeverityBadge({
  severity,
  className,
}: {
  severity: FindingSeverity
  className?: string
}) {
  const meta = SEVERITY_META[severity]

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono text-[0.625rem] font-semibold tracking-[0.15em] uppercase",
        meta.className,
        className
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {meta.label}
    </span>
  )
}

/** Resumo compacto `3 críticas · 5 altas · …`, só com severidades > 0. */
export function SeverityCountsRow({
  counts,
  className,
}: {
  counts?: SeverityCounts | null
  className?: string
}) {
  if (!counts) return null

  const presentes = SEVERITY_ORDER.filter((sev) => (counts[sev] ?? 0) > 0)
  if (presentes.length === 0) {
    return (
      <span className={cn("text-xs text-muted-foreground", className)}>
        Sem achados
      </span>
    )
  }

  return (
    <span className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", className)}>
      {presentes.map((sev) => (
        <span
          key={sev}
          className={cn(
            "font-mono text-[0.625rem] font-semibold tracking-[0.12em] uppercase",
            SEVERITY_META[sev].className
          )}
        >
          {counts[sev]} {SEVERITY_META[sev].label}
        </span>
      ))}
    </span>
  )
}
