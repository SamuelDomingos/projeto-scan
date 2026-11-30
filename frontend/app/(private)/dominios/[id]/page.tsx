"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { Globe2 } from "lucide-react"

import type { ScanDetail } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AssetGraphCard } from "@/app/(private)/meus-scans/[id]/_components/asset-graph-card"
import { DomainDetailHeader } from "./_components/domain-detail-header"
import { DomainScans } from "./_components/domain-scans"
import { DomainStats } from "./_components/domain-stats"
import { useDomainDetail } from "./_hooks/use-domain-detail"

export default function DominioDetalhePage() {
  const params = useParams<{ id: string }>()
  const { dominio, severidades, totalAchados } = useDomainDetail(params?.id)

  if (dominio.isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (!dominio.data) {
    return (
      <div className="flex flex-col items-start gap-3 border border-border p-6">
        <Globe2 className="size-6 text-muted-foreground" aria-hidden />
        <span className="text-sm font-medium">Domínio não encontrado</span>
        <Button asChild variant="outline" size="sm">
          <Link href="/dominios">Voltar aos domínios</Link>
        </Button>
      </div>
    )
  }

  const dados = dominio.data
  const grafo = {
    ...dados,
    findings: dados.achados,
  } as unknown as ScanDetail

  return (
    <>
      <DomainDetailHeader dominio={dados} />

      <DomainStats
        dominio={dados}
        severidades={severidades}
        totalAchados={totalAchados}
      />

      <AssetGraphCard scan={grafo} />

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-sm font-semibold tracking-wider uppercase">
            Memória do domínio
          </h2>
          <span className="font-mono text-[0.625rem] text-muted-foreground">
            {dados.scans.length} execuções registradas
          </span>
        </div>

        <DomainScans dominio={dados} />
      </section>
    </>
  )
}
