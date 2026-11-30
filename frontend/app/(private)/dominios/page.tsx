"use client"

import * as React from "react"

import { useDominios } from "@/hooks/use-domains"
import { CreateDomainDialog } from "./_components/create-domain-dialog"
import { DomainItem, DomainsEmpty } from "./_components/domain-item"
import { PageHeader } from "@/components/scan/page-header"
import { Skeleton } from "@/components/ui/skeleton"

export default function DominiosPage() {
  const [aberto, setAberto] = React.useState(false)

  const dominios = useDominios()

  const lista = dominios.data ?? []
  const autorizados = lista.filter((item) => item.authorizationConfirmed).length

  return (
    <>
      <PageHeader
        eyebrow="// alvos"
        titulo="Domínios"
        descricao="Alvos cadastrados pela conta. Um domínio sem autorização confirmada não pode ser escaneado."
        acoes={
          <CreateDomainDialog aberto={aberto} onAbertoChange={setAberto} />
        }
      />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase">
        <span>{lista.length} domínios</span>
        <span className="text-primary">{autorizados} autorizados</span>
        <span>{lista.length - autorizados} pendentes</span>
      </div>

      {dominios.isLoading && (
        <div className="flex flex-col gap-3">
          {[0, 1].map((indice) => (
            <Skeleton key={indice} className="h-24 w-full" />
          ))}
        </div>
      )}

      {!dominios.isLoading && lista.length === 0 && <DomainsEmpty />}

      <ul className="flex flex-col gap-3">
        {lista.map((dominio) => (
          <DomainItem key={dominio.id} dominio={dominio} />
        ))}
      </ul>
    </>
  )
}
