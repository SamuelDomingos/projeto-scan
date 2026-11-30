import { cn } from "@/lib/utils"
import { STATUS_META } from "@/lib/scan"
import type { ScanStatus } from "@/lib/api"

export function StatusPill({
  status,
  className,
}: {
  status: ScanStatus
  className?: string
}) {
  const meta = STATUS_META[status]

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 px-2.5 py-1 font-mono text-[0.625rem] font-semibold tracking-[0.15em] uppercase",
        meta.bg,
        meta.text,
        className
      )}
      title={meta.hint}
    >
      <span className={cn("size-1.5 rounded-full", meta.dot)} aria-hidden />
      {meta.label}
    </span>
  )
}
