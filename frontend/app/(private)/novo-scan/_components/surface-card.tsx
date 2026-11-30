"use client"

import Link from "next/link"

import type { Domain, DomainDetail } from "@/lib/api"
import { SEVERITY_ORDER } from "@/lib/scan"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

/** Memória do alvo exibida ANTES de iniciar o scan. */
export function SurfaceCard({
  dominio,
  detalhe,
  carregando,
}: {
  dominio?: Domain
  detalhe?: DomainDetail
  carregando: boolean
}) {
  if (!dominio) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Superfície já conhecida</CardTitle>
          <CardDescription>
            O motor começa lembrando o que já existe deste alvo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="border border-dashed border-border p-4 text-sm text-muted-foreground">
            Domínio novo para a conta. O primeiro scan cria a memória do alvo:
            URLs, portas, tecnologias, achados e cobertura.
          </p>
        </CardContent>
      </Card>
    )
  }

  const totalAchados = Object.values(detalhe?.severidades ?? {}).reduce(
    (soma, valor) => soma + Number(valor ?? 0),
    0
  )
  const superficie = detalhe?.superficie

  return (
    <Card>
      <CardHeader>
        <CardTitle>Superfície já conhecida</CardTitle>
        <CardDescription>
          Memória de {dominio.name}: o novo scan continua daqui, não do zero.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {carregando && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((indice) => (
              <Skeleton key={indice} className="h-14 w-full" />
            ))}
          </div>
        )}

        {!carregando && detalhe && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metrica rotulo="scans" valor={dominio._count?.scans ?? 0} />
              <Metrica rotulo="achados" valor={totalAchados} />
              <Metrica rotulo="URLs" valor={superficie?.urls ?? 0} />
              <Metrica rotulo="endpoints" valor={superficie?.endpoints ?? 0} />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[0.625rem] text-muted-foreground">
              <span>{superficie?.parametros ?? 0} parâmetros</span>
              <span className="text-border">/</span>
              <span>{superficie?.portas ?? 0} portas</span>
              <span className="text-border">/</span>
              <span>
                {SEVERITY_ORDER.map((severidade) => {
                  const total = Number(detalhe.severidades[severidade] ?? 0)
                  return total > 0 ? `${severidade} ${total}` : null
                })
                  .filter(Boolean)
                  .join(" · ") || "sem achados ainda"}
              </span>
            </div>

            {superficie && superficie.tecnologias.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {superficie.tecnologias.slice(0, 10).map((tecnologia) => (
                  <span
                    key={tecnologia}
                    className="border border-border bg-muted/40 px-2 py-1 font-mono text-[0.625rem] text-muted-foreground"
                  >
                    {tecnologia}
                  </span>
                ))}
              </div>
            )}

            <Link
              href={`/dominios/${dominio.id}`}
              className="w-fit font-mono text-[0.625rem] tracking-[0.15em] text-primary uppercase hover:underline"
            >
              ver memória completa do domínio
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function Metrica({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="flex flex-col border border-border bg-muted/20 p-3">
      <span className="font-heading text-lg font-semibold">{valor}</span>
      <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
        {rotulo}
      </span>
    </div>
  )
}
