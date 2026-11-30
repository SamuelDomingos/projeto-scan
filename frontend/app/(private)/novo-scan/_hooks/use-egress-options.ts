"use client"

import { useQuery } from "@tanstack/react-query"

import { scansApi } from "@/lib/api"

export const CHAVE_EGRESS = ["egress-options"] as const

/** Rotas de saída disponíveis. Os nomes vêm do servidor, sem URL. */
export function useEgressOptions() {
  return useQuery({
    queryKey: CHAVE_EGRESS,
    queryFn: () => scansApi.egressOptions(),
    staleTime: 5 * 60 * 1000,
  })
}
