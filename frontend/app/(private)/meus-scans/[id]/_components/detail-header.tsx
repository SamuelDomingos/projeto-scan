"use client"

import Link from "next/link"
import { ArrowLeft, Ban, Clock, Globe } from "lucide-react"

import type { ScanDetail } from "@/lib/api"
import { formatDuracao, formatUtc, INTENSITY_META, PROFILE_META, SCAN_TYPE_META } from "@/lib/scan"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { ScanProgress } from "@/components/scan/scan-progress"
import { StatusPill } from "@/components/scan/status-pill"
import { RetryScanDialog } from "./retry-scan-dialog"

export function DetailHeader({
  scan,
  cancelando,
  onCancelar,
}: {
  scan: ScanDetail
  cancelando: boolean
  onCancelar: () => void
}) {
  const emExecucao = scan.status === "QUEUED" || scan.status === "RUNNING"

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/meus-scans"
        className="inline-flex w-fit items-center gap-1.5 font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase hover:text-foreground"
      >
        <ArrowLeft className="size-3" />
        histórico
      </Link>

      <div className="flex flex-col gap-4 border-b border-border pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <span className="flex flex-wrap items-center gap-3">
              <h1 className="font-heading text-2xl font-semibold tracking-wider uppercase">
                {scan.label || scan.domain.name}
              </h1>
              <StatusPill status={scan.status} />
            </span>

            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Globe className="size-3" aria-hidden />
                {scan.domain.name}
              </span>
              <span className="text-border">/</span>
              <span className="font-mono">{scan.target}</span>
              <span className="text-border">/</span>
              <span>
                tipo{" "}
                {SCAN_TYPE_META[scan.scanType]?.label ?? scan.scanType}
              </span>
              <span className="text-border">/</span>
              <span>perfil {PROFILE_META[scan.profile]?.label ?? scan.profile}</span>
              <span className="text-border">/</span>
              <span>
                intensidade{" "}
                {INTENSITY_META[scan.intensity]?.label ?? scan.intensity}
              </span>
              <span className="text-border">/</span>
              <span>modo {scan.mode.toLowerCase()}</span>
              <span className="text-border">/</span>
              <span className="font-mono">saída {scan.egress}</span>
            </span>

            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.625rem] text-muted-foreground">
              <span className="flex items-center gap-1">
                <Clock className="size-3" aria-hidden />
                início {formatUtc(scan.startedAt ?? scan.queuedAt)}
              </span>
              {scan.finishedAt && <span>fim {formatUtc(scan.finishedAt)}</span>}
              <span>duração {formatDuracao(scan.startedAt, scan.finishedAt)}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!emExecucao && <RetryScanDialog scanId={scan.id} />}

            {emExecucao && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm" disabled={cancelando}>
                    <Ban />
                    Cancelar
                  </Button>
                </AlertDialogTrigger>

                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Cancelar este scan?</AlertDialogTitle>
                    <AlertDialogDescription>
                      O worker interrompe o que estiver em execução. Os eventos e
                      achados já registrados permanecem no histórico.
                    </AlertDialogDescription>
                  </AlertDialogHeader>

                  <AlertDialogFooter>
                    <AlertDialogCancel>Manter</AlertDialogCancel>
                    <AlertDialogAction onClick={onCancelar}>
                      Cancelar scan
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>

        <ScanProgress scan={scan} />
      </div>
    </div>
  )
}
