"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { getErrorMessage, scansApi, type ScanStatus } from "@/lib/api"
import { useScanStream } from "@/hooks/use-scan-stream"

const ATIVOS: ScanStatus[] = ["QUEUED", "RUNNING"]
const INTERVALO_STREAM_MS = 1500

/**
 * Detalhe do scan: carrega, assina o SSE (invalida ao receber evento) e faz
 * polling de reserva para quem estiver em execução. A invalidação do stream é
 * limitada a uma por janela — evita re-render a cada evento e a tela "pulando".
 */
export function useScanDetalhe(scanId: string | undefined) {
  const queryClient = useQueryClient()
  const janela = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const query = useQuery({
    queryKey: ["scan", scanId],
    queryFn: () => scansApi.detail(scanId as string),
    enabled: Boolean(scanId),
    refetchInterval: (resultado) =>
      resultado.state.data && ATIVOS.includes(resultado.state.data.status)
        ? 5000
        : false,
  })

  useScanStream(scanId, () => {
    if (janela.current) return

    janela.current = setTimeout(() => {
      janela.current = null
      void queryClient.invalidateQueries({ queryKey: ["scan", scanId] })
      void queryClient.invalidateQueries({ queryKey: ["scans"] })
    }, INTERVALO_STREAM_MS)
  })

  React.useEffect(() => {
    return () => {
      if (janela.current) clearTimeout(janela.current)
    }
  }, [])

  return query
}

/**
 * Superfície COMPLETA do scan para o grafo (o detalhe traz só uma amostra).
 * Payload grande num alvo com 13 mil ativos: busca menos vezes que o detalhe.
 */
export function useScanGrafo(scanId: string | undefined, ativo = false) {
  return useQuery({
    queryKey: ["scan-graph", scanId],
    queryFn: () => scansApi.graph(scanId as string),
    enabled: Boolean(scanId),
    refetchInterval: ativo ? 10_000 : false,
  })
}

/** Gera (ou regenera) o resumo executivo e os prompts de correção via IA. */export function useAnalisarScan(scanId: string | undefined) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => scansApi.analyze(scanId as string),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["scan", scanId] })
      toast.success("Análise gerada")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível gerar a análise"))
    },
  })
}
