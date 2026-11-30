"use client"

import Link from "next/link"
import { CheckCircle2, Globe, ScanLine, ShieldAlert } from "lucide-react"

import { formatNumber } from "@/lib/format.utils"
import { SEVERITY_ORDER } from "@/lib/scan"
import { PageHeader } from "@/components/scan/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useMetricas } from "@/hooks/use-metrics"
import { MetricCard } from "./_components/metric-card"
import { ScansPerDayChart } from "./_components/scans-per-day-chart"
import { SeverityBreakdown } from "./_components/severity-breakdown"
import { StatusBreakdown } from "./_components/status-breakdown"

export default function MetricasPage() {
  const resumo = useMetricas()

  if (resumo.isLoading) {
    return (
      <>
        <PageHeader
          eyebrow="// inteligência"
          titulo="Métricas"
          descricao="Volume, severidade e evolução das varreduras."
        />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((indice) => (
            <Skeleton key={indice} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
      </>
    )
  }

  const dados = resumo.data
  if (!dados) return null

  const concluidos = dados.scansByStatus.COMPLETED ?? 0
  const finalizados =
    concluidos +
    (dados.scansByStatus.FAILED ?? 0) +
    (dados.scansByStatus.CANCELLED ?? 0)
  const taxaConclusao =
    finalizados > 0 ? Math.round((concluidos / finalizados) * 100) : 0

  const totalAchados = SEVERITY_ORDER.reduce(
    (soma, severidade) => soma + (dados.findingsBySeverity[severidade] ?? 0),
    0
  )

  return (
    <>
      <PageHeader
        eyebrow="// inteligência"
        titulo="Métricas"
        descricao="Volume, severidade e evolução das varreduras nos últimos 30 dias."
        acoes={
          <Button asChild variant="outline" size="sm">
            <Link href="/novo-scan">Novo scan</Link>
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          rotulo="Scans"
          valor={formatNumber(dados.totalScans)}
          detalhe={`${concluidos} concluídos`}
          Icone={ScanLine}
        />
        <MetricCard
          rotulo="Domínios"
          valor={formatNumber(dados.totalDomains)}
          detalhe="alvos cadastrados"
          Icone={Globe}
        />
        <MetricCard
          rotulo="Taxa de conclusão"
          valor={`${taxaConclusao}%`}
          detalhe={`${finalizados} finalizados`}
          Icone={CheckCircle2}
        />
        <MetricCard
          rotulo="Achados"
          valor={formatNumber(totalAchados)}
          detalhe="todas as severidades"
          Icone={ShieldAlert}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ScansPerDayChart serie={dados.scansPerDay} />

        <div className="flex flex-col gap-6">
          <SeverityBreakdown
            porSeveridade={dados.findingsBySeverity}
            total={totalAchados}
          />
          <StatusBreakdown porStatus={dados.scansByStatus} />
        </div>
      </div>

      <p className="font-mono text-[0.625rem] text-muted-foreground">
        Score médio: {dados.averageScore} · atualizado a cada abertura da página
      </p>
    </>
  )
}
