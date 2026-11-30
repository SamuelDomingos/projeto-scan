"use client"

import * as React from "react"

import type { DomainFinding } from "@/lib/api"
import { formatUtc, SEVERITY_META, SEVERITY_ORDER } from "@/lib/scan"
import { cn } from "@/lib/utils"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { FindingList } from "@/components/scan/finding-list"
import { SeverityBadge } from "@/components/scan/severity-badge"

/**
 * Dialog grande: lista de achados à esquerda, detalhe à direita.
 * O detalhe usa o MESMO FindingList da página de scan — sem navegar.
 */
export function DomainFindingsDialog({
  achados,
  children,
}: {
  achados: DomainFinding[]
  children: React.ReactNode
}) {
  const [selecionadoId, setSelecionadoId] = React.useState<string | null>(null)
  const atual =
    achados.find((item) => item.id === selecionadoId) ?? achados[0] ?? null

  return (
    <Dialog
      onOpenChange={(aberto) => {
        if (aberto) setSelecionadoId(achados[0]?.id ?? null)
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>

      <DialogContent className="flex h-[88vh] max-h-[92vh] w-full flex-col overflow-hidden sm:max-w-5xl">
        <DialogHeader className="shrink-0">
          <DialogTitle>Achados do domínio</DialogTitle>
          <DialogDescription>
            {achados.length} achado(s) único(s) neste domínio. Selecione um à
            esquerda para ver descrição, reprodução, evidência e correção.
          </DialogDescription>
        </DialogHeader>

        {achados.length === 0 ? (
          <p className="border border-dashed border-border p-6 text-sm text-muted-foreground">
            Nenhum achado registrado neste domínio ainda.
          </p>
        ) : (
          <div className="grid min-h-0 flex-1 grid-rows-2 gap-4 md:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] md:grid-rows-1">
            <ScrollArea className="h-full min-h-0 border border-border">
              <div className="flex flex-col gap-4 p-3">
                {SEVERITY_ORDER.map((severidade) => {
                  const itens = achados.filter(
                    (item) => item.severity === severidade
                  )
                  if (itens.length === 0) return null
                  const meta = SEVERITY_META[severidade]

                  return (
                    <section key={severidade} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between border-b border-border pb-1">
                        <h3
                          className={cn(
                            "text-[0.625rem] font-semibold tracking-[0.15em] uppercase",
                            meta.className
                          )}
                        >
                          {meta.label}
                        </h3>
                        <span className="font-mono text-[0.625rem] text-muted-foreground">
                          {itens.length}
                        </span>
                      </div>

                      {itens.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelecionadoId(item.id)}
                          className={cn(
                            "flex flex-col gap-1 border p-2 text-left transition-colors",
                            item.id === atual?.id
                              ? "border-primary/60 bg-primary/10"
                              : "border-border bg-muted/20 hover:border-primary/40"
                          )}
                        >
                          <span className="text-xs font-medium leading-snug">
                            {item.title}
                          </span>
                          <span className="flex flex-wrap items-center gap-x-2 font-mono text-[0.5625rem] text-muted-foreground">
                            <SeverityBadge
                              severity={item.severity}
                              className="w-14"
                            />
                            <span>{item.tool}</span>
                            {item.ocorrencias > 1 && (
                              <span className="text-primary">
                                {item.ocorrencias}x
                              </span>
                            )}
                            <span className="text-border">/</span>
                            <span>{formatUtc(item.createdAt)}</span>
                          </span>
                        </button>
                      ))}
                    </section>
                  )
                })}
              </div>
            </ScrollArea>

            <ScrollArea className="h-full min-h-0 border border-border">
              <div className="flex flex-col gap-3 p-4">
                {atual && (
                  <>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border pb-3 font-mono text-[0.625rem] text-muted-foreground">
                      <span>{atual.scan.label || atual.scan.target}</span>
                      <span className="text-border">/</span>
                      <span>{formatUtc(atual.createdAt)}</span>
                      {atual.status && (
                        <>
                          <span className="text-border">/</span>
                          <span>{atual.status}</span>
                        </>
                      )}
                      {atual.ocorrencias > 1 && (
                        <>
                          <span className="text-border">/</span>
                          <span className="text-primary">
                            {atual.ocorrencias} ocorrências em {atual.scanIds.length} scan(s)
                          </span>
                        </>
                      )}
                    </div>

                    {atual.datas.length > 1 && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[0.625rem] text-muted-foreground">
                        <span className="uppercase">registrado em:</span>
                        {atual.datas.map((data) => (
                          <span key={data}>{formatUtc(data)}</span>
                        ))}
                      </div>
                    )}

                    <FindingList findings={[atual]} />
                  </>
                )}
              </div>
            </ScrollArea>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
