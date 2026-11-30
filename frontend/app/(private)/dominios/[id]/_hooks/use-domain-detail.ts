"use client"

import { useDominio } from "@/hooks/use-domains"

/** Carrega a "memória do domínio": dados do alvo + scans + severidades. */
export function useDomainDetail(id: string | undefined) {
  const dominio = useDominio(id)

  const severidades = dominio.data?.severidades ?? {}
  const totalAchados = Object.values(severidades).reduce(
    (soma, valor) => soma + Number(valor ?? 0),
    0
  )

  return { dominio, severidades, totalAchados }
}
