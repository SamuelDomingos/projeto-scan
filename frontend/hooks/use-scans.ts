"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
  getErrorMessage,
  scansApi,
  type CreateScanRequest,
  type ScanStatus,
} from "@/lib/api"

export const CHAVE_SCANS = ["scans"] as const

const ATIVOS: ScanStatus[] = ["QUEUED", "RUNNING"]

/** Lista com polling automático enquanto houver scan ativo. */
export function useScans(
  filtro: "TODOS" | ScanStatus = "TODOS",
  domainId?: string
) {
  return useQuery({
    queryKey: [...CHAVE_SCANS, filtro, domainId ?? ""],
    queryFn: () =>
      scansApi.list({
        ...(filtro === "TODOS" ? {} : { status: filtro }),
        ...(domainId ? { domainId } : {}),
      }),
    refetchInterval: (query) =>
      query.state.data?.items.some((scan) => ATIVOS.includes(scan.status))
        ? 4000
        : false,
  })
}

export function useCriarScan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: CreateScanRequest) => scansApi.create(data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_SCANS })
      toast.success("Scan enfileirado")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível criar o scan"))
    },
  })
}

export function useRepetirScan(scanId: string | undefined) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (mode: "restart" | "resume") =>
      scansApi.retry(scanId as string, { mode }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_SCANS })
      toast.success("Scan reenfileirado")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível repetir o scan"))
    },
  })
}

export function useCancelarScan(scanId: string | undefined) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => scansApi.cancel(scanId as string),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["scan", scanId] })
      void queryClient.invalidateQueries({ queryKey: CHAVE_SCANS })
      toast.success("Scan cancelado")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível cancelar"))
    },
  })
}
