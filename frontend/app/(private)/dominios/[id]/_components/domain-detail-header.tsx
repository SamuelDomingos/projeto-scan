"use client"

import Link from "next/link"
import { ArrowLeft, Globe, Plus, ShieldCheck, ShieldQuestion } from "lucide-react"

import type { DomainDetail } from "@/lib/api"
import { formatUtc } from "@/lib/scan"
import { Button } from "@/components/ui/button"

/** Cabeçalho da memória do domínio: identidade, autorização e atalhos. */
export function DomainDetailHeader({ dominio }: { dominio: DomainDetail }) {
  const totalScans = dominio._count?.scans ?? dominio.scans.length

  return (
    <div className="flex flex-col gap-4 border-b border-border pb-6">
      <Link
        href="/dominios"
        className="inline-flex w-fit items-center gap-1.5 font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase hover:text-foreground"
      >
        <ArrowLeft className="size-3" />
        histórico de alvos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-2xl font-semibold tracking-wider uppercase">
              {dominio.name}
            </h1>

            {dominio.authorizationConfirmed ? (
              <span className="inline-flex items-center gap-1.5 bg-primary/10 px-2 py-1 font-mono text-[0.5625rem] font-semibold tracking-[0.15em] text-primary uppercase">
                <ShieldCheck className="size-3" aria-hidden />
                autorizado
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 bg-muted px-2 py-1 font-mono text-[0.5625rem] font-semibold tracking-[0.15em] text-muted-foreground uppercase">
                <ShieldQuestion className="size-3" aria-hidden />
                sem autorização
              </span>
            )}
          </span>

          {dominio.description && (
            <p className="max-w-2xl text-sm text-muted-foreground">
              {dominio.description}
            </p>
          )}

          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.625rem] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Globe className="size-3" aria-hidden />
              {totalScans} {totalScans === 1 ? "scan" : "scans"}
            </span>
            <span className="text-border">/</span>
            <span>criado {formatUtc(dominio.createdAt)}</span>
            {dominio.authorizedAt && (
              <>
                <span className="text-border">/</span>
                <span>autorizado {formatUtc(dominio.authorizedAt)}</span>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/meus-scans">Todos os scans</Link>
          </Button>
          {dominio.authorizationConfirmed && (
            <Button asChild size="sm">
              <Link href="/novo-scan">
                <Plus />
                Novo scan
              </Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
