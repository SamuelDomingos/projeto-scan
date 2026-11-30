"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { ScanLine } from "lucide-react"

import { useCancelarScan } from "@/hooks/use-scans"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AiAnalysisCard } from "./_components/ai-analysis-card"
import { AssetGraphCard } from "./_components/asset-graph-card"
import { ChainsCard } from "./_components/chains-card"
import { CoverageCard } from "./_components/coverage-card"
import { DetailHeader } from "./_components/detail-header"
import { EventsCard } from "./_components/events-card"
import { FindingsCard } from "./_components/findings-card"
import { PipelineCard } from "./_components/pipeline-card"
import { ReportActions } from "./_components/report-actions"
import { ScanSummaryCard } from "./_components/scan-summary-card"
import { useAnalisarScan, useScanDetalhe } from "./_hooks/use-scan-detail"

export default function ScanDetalhePage() {
  const params = useParams<{ id: string }>()
  const scanId = params?.id

  const scan = useScanDetalhe(scanId)
  const cancelar = useCancelarScan(scanId)
  const analisar = useAnalisarScan(scanId)

  if (scan.isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!scan.data) {
    return (
      <div className="flex flex-col items-start gap-3 border border-border p-6">
        <ScanLine className="size-6 text-muted-foreground" aria-hidden />
        <span className="text-sm font-medium">Scan não encontrado</span>
        <Button asChild variant="outline" size="sm">
          <Link href="/meus-scans">Voltar ao histórico</Link>
        </Button>
      </div>
    )
  }

  const dados = scan.data

  return (
    <>
      <DetailHeader
        scan={dados}
        cancelando={cancelar.isPending}
        onCancelar={() => cancelar.mutate()}
      />

      {dados.error && (
        <div className="border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {dados.error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          <PipelineCard scan={dados} />

          <AssetGraphCard scan={dados} />
          <CoverageCard scan={dados} />

          <ChainsCard scan={dados} />
          <EventsCard scan={dados} />
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-20 lg:self-start">
          <AiAnalysisCard
            scan={dados}
            gerando={analisar.isPending}
            onGerar={() => analisar.mutate()}
          />
          <ScanSummaryCard scan={dados} />
          <ReportActions scanId={dados.id} />
        </aside>
      </div>

      <FindingsCard scan={dados} />
    </>
  )
}
