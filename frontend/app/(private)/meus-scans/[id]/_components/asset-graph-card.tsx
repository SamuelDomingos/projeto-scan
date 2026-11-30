"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { Layers, Maximize2 } from "lucide-react"

import type { AssetType, ScanDetail, ScanAsset } from "@/lib/api"
import { useScanGrafo } from "../_hooks/use-scan-detail"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"

const AssetGraphMap = dynamic(
  () => import("./asset-graph-map").then((modulo) => modulo.AssetGraphMap),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[420px] w-full" />,
  }
)

const TIPOS: AssetType[] = [
  "DOMAIN",
  "SUBDOMAIN",
  "IP",
  "PORT",
  "URL",
  "ENDPOINT",
  "PARAMETER",
  "TECHNOLOGY",
  "SECRET",
]

const ROTULOS: Record<AssetType, string> = {
  DOMAIN: "Domínio",
  SUBDOMAIN: "Subdomínio",
  IP: "IP",
  PORT: "Porta",
  URL: "URL",
  ENDPOINT: "Endpoint",
  PARAMETER: "Parâmetro",
  TECHNOLOGY: "Tecnologia",
  SECRET: "Segredo",
}

/** Até 8 valores por tipo; o restante vira contador. */
function resumir(ativos: ScanAsset[], total: number) {
  return {
    total,
    chips: ativos.slice(0, 8),
    restantes: Math.max(0, total - 8),
  }
}

/** Superfície descoberta: grafo interativo, contagem por tipo e amostra. */
export function AssetGraphCard({ scan }: { scan: ScanDetail }) {
  const ativo = scan.status === "RUNNING" || scan.status === "QUEUED"
  const grafo = useScanGrafo(scan.id, ativo)

  // Grafo usa a superfície completa; o detalhe (amostra) serve de fallback
  // enquanto o endpoint pesado carrega.
  const ativos = grafo.data?.assets ?? scan.assets ?? []
  const totais = scan.assetTotals ?? {}
  const totalAtivos =
    Object.values(totais).reduce<number>((soma, valor) => soma + (valor ?? 0), 0) ||
    ativos.length
  const porTipo = new Map<AssetType, ScanAsset[]>()

  for (const ativo of ativos) {
    const lista = porTipo.get(ativo.type) ?? []
    lista.push(ativo)
    porTipo.set(ativo.type, lista)
  }

  const tecnologias = porTipo.get("TECHNOLOGY") ?? []

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Layers className="size-4 text-primary" aria-hidden />
          Superfície ({totalAtivos})
        </CardTitle>
        <CardDescription>
          {ativos.length > 0
            ? `${ativos.length} de ${totalAtivos} ativos no grafo${
                ativo ? " (atualiza a cada 10s)" : ""
              }. Arraste os nós; use a tela cheia para explorar.`
            : "Ativos descobertos pelo worker. Arraste os nós; use a tela cheia para explorar."}
        </CardDescription>

        {ativos.length > 0 && (
          <CardAction>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <Maximize2 />
                  Tela cheia
                </Button>
              </DialogTrigger>

              <DialogContent className="flex h-[92vh] w-[96vw] max-w-none flex-col gap-3 p-4 sm:max-w-none">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Layers className="size-4 text-primary" aria-hidden />
                    Superfície
                  </DialogTitle>
                  <DialogDescription>
                    Arraste os nós, use o scroll para zoom e o arrasto do fundo
                    para mover. {totalAtivos} ativos ·{" "}
                    {scan.findings?.length ?? 0} achados.
                  </DialogDescription>
                </DialogHeader>

                <div className="min-h-0 flex-1">
                  <AssetGraphMap
                    assets={ativos}
                    findings={scan.findings ?? []}
                    preencher
                  />
                </div>
              </DialogContent>
            </Dialog>
          </CardAction>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {ativos.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum ativo registrado ainda. A superfície aparece conforme o worker
            conclui cada etapa.
          </p>
        )}

        {ativos.length > 0 && (
          <>
            <AssetGraphMap
              assets={ativos}
              findings={scan.findings ?? []}
            />

            <div className="flex flex-col gap-3">
              {TIPOS.filter((tipo) => (porTipo.get(tipo)?.length ?? 0) > 0).map(
                (tipo) => {
                  const resumo = resumir(
                    porTipo.get(tipo) ?? [],
                    totais[tipo] ?? porTipo.get(tipo)?.length ?? 0
                  )

                  return (
                    <div
                      key={tipo}
                      className="flex flex-col gap-1.5 border-b border-border pb-3 last:border-b-0 last:pb-0"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
                          {ROTULOS[tipo]}
                        </span>
                        <span className="font-mono text-[0.625rem] text-foreground">
                          {resumo.total}
                        </span>
                      </span>

                      <span className="flex flex-wrap gap-1">
                        {resumo.chips.map((ativo) => (
                          <code
                            key={ativo.id}
                            className="max-w-full truncate bg-muted px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground"
                            title={ativo.value}
                          >
                            {ativo.value}
                          </code>
                        ))}
                        {resumo.restantes > 0 && (
                          <span className="font-mono text-[0.625rem] text-muted-foreground">
                            +{resumo.restantes}
                          </span>
                        )}
                      </span>
                    </div>
                  )
                }
              )}
            </div>
          </>
        )}

        {tecnologias.length > 0 && (
          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-primary uppercase">
              tecnologias detectadas
            </span>

            <span className="flex flex-wrap gap-1">
              {tecnologias.map((ativo) => (
                <code
                  key={ativo.id}
                  className="border border-primary/30 bg-primary/5 px-1.5 py-0.5 font-mono text-[0.625rem] text-primary"
                >
                  {ativo.value}
                </code>
              ))}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
