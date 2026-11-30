"use client"

import Link from "next/link"
import { ScanLine } from "lucide-react"

import type { DomainDetail } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { ScanListItem } from "@/app/(private)/meus-scans/_components/scan-list-item"

/** Histórico de execuções do domínio, do mais recente para o mais antigo. */
export function DomainScans({ dominio }: { dominio: DomainDetail }) {
  if (dominio.scans.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 border border-dashed border-border p-8">
        <ScanLine className="size-6 text-muted-foreground" aria-hidden />
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">
            Nenhum scan neste domínio ainda
          </span>
          <span className="text-sm text-muted-foreground">
            O primeiro scan cria a memória do alvo: superfície, achados e
            cobertura ficam registrados aqui.
          </span>
        </div>
        {dominio.authorizationConfirmed && (
          <Button asChild variant="outline" size="sm">
            <Link href="/novo-scan">Iniciar scan</Link>
          </Button>
        )}
      </div>
    )
  }

  return (
    <ul className="flex flex-col gap-3">
      {dominio.scans.map((scan) => (
        <li key={scan.id}>
          <ScanListItem scan={scan} />
        </li>
      ))}
    </ul>
  )
}
