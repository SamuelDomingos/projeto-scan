"use client"

import Link from "next/link"
import { ArrowRight, Globe, ShieldCheck, ShieldQuestion } from "lucide-react"

import type { Domain } from "@/lib/api"
import { formatUtc } from "@/lib/scan"
import { StatusPill } from "@/components/scan/status-pill"

/**
 * Card inteiro clicável: abre a memória do domínio (scans + severidades).
 * Sem botões de ação na listagem — a navegação é o próprio card.
 */
export function DomainItem({ dominio }: { dominio: Domain }) {
  const ultimo = dominio.scans?.[0]

  return (
    <li>
      <Link
        href={`/dominios/${dominio.id}`}
        className="group flex flex-col gap-3 border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-card/80 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-heading text-base font-semibold tracking-wide group-hover:text-primary">
              {dominio.name}
            </span>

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

            {ultimo && <StatusPill status={ultimo.status} />}
          </span>

          {dominio.description && (
            <span className="text-xs text-muted-foreground">
              {dominio.description}
            </span>
          )}

          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.625rem] text-muted-foreground">
            <span>{dominio._count?.scans ?? 0} scans</span>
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

        <span className="flex items-center gap-1 font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase">
          abrir memória
          <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>
    </li>
  )
}

export function DomainsEmpty() {
  return (
    <div className="flex flex-col items-start gap-3 border border-dashed border-border p-10">
      <Globe className="size-6 text-muted-foreground" aria-hidden />
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">Nenhum domínio ainda</span>
        <span className="text-sm text-muted-foreground">
          Cadastre o primeiro alvo para liberar a criação de scans.
        </span>
      </div>
    </div>
  )
}
