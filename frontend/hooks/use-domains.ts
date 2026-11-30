"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
  domainsApi,
  getErrorMessage,
  type CreateDomainRequest,
  type UpdateDomainRequest,
} from "@/lib/api"

export const CHAVE_DOMINIOS = ["domains"] as const

export function useDominios() {
  return useQuery({
    queryKey: CHAVE_DOMINIOS,
    queryFn: () => domainsApi.list(),
  })
}

export function useDominio(id: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE_DOMINIOS, id],
    queryFn: () => domainsApi.detail(id as string),
    enabled: Boolean(id),
  })
}

export function useCriarDominio() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: CreateDomainRequest) => domainsApi.create(data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_DOMINIOS })
      toast.success("Domínio cadastrado")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível cadastrar"))
    },
  })
}

export function useAtualizarDominio() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateDomainRequest }) =>
      domainsApi.update(id, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_DOMINIOS })
      toast.success("Domínio atualizado")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível atualizar"))
    },
  })
}

export function useRemoverDominio() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => domainsApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_DOMINIOS })
      toast.success("Domínio removido")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível remover"))
    },
  })
}
