"use client"

import type { DomainDetail } from "@/lib/api"
import { SEVERITY_META, SEVERITY_ORDER } from "@/lib/scan"
import { DomainFindingsDialog } from "./domain-findings-dialog"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { cn } from "@/lib/utils"

/** Resumo acumulado do domínio: total de scans e achados por severidade. */
export function DomainStats({
  dominio,
  severidades,
  totalAchados,
}: {
  dominio: DomainDetail
  severidades: Record<string, number>
  totalAchados: number
}) {
  const scans = dominio._count?.scans ?? dominio.scans.length
  const ultimo = dominio.scans[0]

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xs text-muted-foreground">
            Scans no domínio
          </CardTitle>
        </CardHeader>
        <CardContent>
          <span className="font-heading text-2xl font-semibold">{scans}</span>
          {ultimo && (
            <p className="font-mono text-[0.625rem] text-muted-foreground">
              último em {ultimo.queuedAt ? new Date(ultimo.queuedAt).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—"}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xs text-muted-foreground">
            Achados acumulados
          </CardTitle>
        </CardHeader>
        <CardContent>
          <span className="font-heading text-2xl font-semibold">
            {totalAchados}
          </span>
          <p className="font-mono text-[0.625rem] text-muted-foreground">
            em todos os scans
          </p>
        </CardContent>
      </Card>

      <DomainFindingsDialog achados={dominio.achados}>
        <button
          type="button"
          className="w-full cursor-pointer text-left sm:col-span-2"
          aria-label="Ver achados por severidade"
        >
          <Card className="h-full transition-colors hover:border-primary/40">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-xs text-muted-foreground">
                Por severidade
                <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-primary uppercase">
                  ver achados
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
              {SEVERITY_ORDER.map((severidade) => {
                const total = Number(severidades[severidade] ?? 0)
                const meta = SEVERITY_META[severidade]
                return (
                  <span key={severidade} className="flex flex-col">
                    <span
                      className={cn(
                        "font-heading text-xl font-semibold",
                        meta.className
                      )}
                    >
                      {total}
                    </span>
                    <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
                      {meta.label}
                    </span>
                  </span>
                )
              })}
            </CardContent>
          </Card>
        </button>
      </DomainFindingsDialog>
      <Card className="col-span-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs text-muted-foreground">
            Superfície conhecida
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
            <Metrica rotulo="URLs" valor={dominio.superficie.urls} />
            <Metrica rotulo="endpoints" valor={dominio.superficie.endpoints} />
            <Metrica rotulo="parâmetros" valor={dominio.superficie.parametros} />
            <Metrica rotulo="portas" valor={dominio.superficie.portas} />
          </div>

          {dominio.superficie.tecnologias.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {dominio.superficie.tecnologias.map((tecnologia) => (
                <span
                  key={tecnologia}
                  className="border border-border bg-muted/40 px-2 py-1 font-mono text-[0.625rem] text-muted-foreground"
                >
                  {tecnologia}
                </span>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Metrica({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <span className="flex flex-col">
      <span className="font-heading text-lg font-semibold">{valor}</span>
      <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
        {rotulo}
      </span>
    </span>
  )
}
