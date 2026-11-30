"use client"

import Link from "next/link"
import { Plus } from "lucide-react"

import { PageHeader } from "@/components/scan/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ScanFilters } from "./_components/scan-filters"
import { ScanListItem } from "./_components/scan-list-item"
import { ScansEmpty } from "./_components/scans-empty"
import { useScanList } from "./_hooks/use-scan-list"

export default function MeusScansPage() {
  const { filtro, setFiltro, dominioId, setDominioId, scans, itens } =
    useScanList()

  return (
    <>
      <PageHeader
        eyebrow="// histórico"
        titulo="Meus scans"
        descricao="Cada scan mostra o alvo, o passo atual e o resultado. Abra para acompanhar ao vivo."
        acoes={
          <Button asChild>
            <Link href="/novo-scan">
              <Plus />
              Novo scan
            </Link>
          </Button>
        }
      />

      <ScanFilters
        valor={filtro}
        onMudar={setFiltro}
        dominioId={dominioId}
        onMudarDominio={setDominioId}
      />

      {scans.isLoading && (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((indice) => (
            <Skeleton key={indice} className="h-32 w-full" />
          ))}
        </div>
      )}

      {!scans.isLoading && itens.length === 0 && <ScansEmpty />}

      <ul className="flex flex-col gap-3">
        {itens.map((scan) => (
          <li key={scan.id}>
            <ScanListItem scan={scan} />
          </li>
        ))}
      </ul>

      {scans.data && scans.data.total > itens.length && (
        <p className="text-center text-xs text-muted-foreground">
          Exibindo {itens.length} de {scans.data.total} scans.
        </p>
      )}
    </>
  )
}
