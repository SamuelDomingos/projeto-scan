"use client"

import { useMutation } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"

import { authApi, getErrorMessage } from "@/lib/api"
import { useAuth } from "@/context/auth-context"
import {
  perfilSchema,
  senhaSchema,
  type PerfilFormData,
  type SenhaFormData,
} from "../_schemas/account.schema"

/** Formulários de perfil e senha, com mutations próprias. */
export function useAccountForms() {
  const { user, reload } = useAuth()

  const perfilForm = useForm<PerfilFormData>({
    resolver: zodResolver(perfilSchema),
    values: { name: user?.name ?? "" },
  })

  const senhaForm = useForm<SenhaFormData>({
    resolver: zodResolver(senhaSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  })

  const salvarPerfil = useMutation({
    mutationFn: (data: PerfilFormData) =>
      authApi.updateProfile({ name: data.name?.trim() || undefined }),
    onSuccess: async () => {
      await reload()
      toast.success("Perfil atualizado")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível salvar o perfil"))
    },
  })

  const trocarSenha = useMutation({
    mutationFn: (data: SenhaFormData) =>
      authApi.changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      }),
    onSuccess: () => {
      toast.success("Senha alterada. As outras sessões foram encerradas.")
      senhaForm.reset()
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível trocar a senha"))
    },
  })

  return {
    perfilForm,
    senhaForm,
    salvarPerfil,
    trocarSenha,
    enviarPerfil: perfilForm.handleSubmit((data) => salvarPerfil.mutate(data)),
    enviarSenha: senhaForm.handleSubmit((data) => trocarSenha.mutate(data)),
  }
}
