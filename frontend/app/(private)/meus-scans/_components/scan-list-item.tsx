"use client"

import Link from "next/link"
import { ArrowRight, Clock } from "lucide-react"

import type { Scan } from "@/lib/api"
import { formatDuracao, formatUtc, PROFILE_META } from "@/lib/scan"
import { ScanProgress } from "@/components/scan/scan-progress"
import { SeverityCountsRow } from "@/components/scan/severity-badge"
import { StatusPill } from "@/components/scan/status-pill"

/** Linha clicável do histórico: alvo, estado, progresso e severidades. */
export function ScanListItem({ scan }: { scan: Scan }) {
  return (
    <Link
      href={`/meus-scans/${scan.id}`}
      className="group block border border-border bg-card transition-colors hover:border-primary/40 hover:bg-card/80"
    >
      <div className="flex flex-col gap-4 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-heading text-base font-semibold tracking-wide uppercase">
                {scan.label || scan.domain.name}
              </span>

              <StatusPill status={scan.status} />
            </span>

            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="font-mono">{scan.target}</span>
              <span className="text-border">/</span>
              <span>
                perfil {PROFILE_META[scan.profile]?.label ?? scan.profile}
              </span>
              <span className="text-border">/</span>
              <span className="flex items-center gap-1">
                <Clock className="size-3" aria-hidden />
                {formatUtc(scan.queuedAt)}
              </span>
            </span>
          </div>

          <span className="flex items-center gap-1 font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase">
            abrir
            <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>

        <ScanProgress scan={scan} />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <SeverityCountsRow counts={scan.counts} />

          <span className="font-mono text-[0.625rem] text-muted-foreground">
            duração {formatDuracao(scan.startedAt, scan.finishedAt)}
            {scan.score !== null && ` · score ${scan.score}`}
          </span>
        </div>
      </div>
    </Link>
  )
}
