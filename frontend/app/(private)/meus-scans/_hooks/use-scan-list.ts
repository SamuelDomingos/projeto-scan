"use client"

import * as React from "react"

import type { ScanStatus } from "@/lib/api"
import { useScans } from "@/hooks/use-scans"

/** Estado do filtro + consulta paginada da lista. */
export function useScanList() {
  const [filtro, setFiltro] = React.useState<"TODOS" | ScanStatus>("TODOS")
  const [dominioId, setDominioId] = React.useState<string>("")
  const scans = useScans(filtro, dominioId || undefined)

  return {
    filtro,
    setFiltro,
    dominioId,
    setDominioId,
    scans,
    itens: scans.data?.items ?? [],
  }
}
