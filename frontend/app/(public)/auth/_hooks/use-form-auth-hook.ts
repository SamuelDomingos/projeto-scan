import { useMutation } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { authApi, getErrorMessage } from "@/lib/api"
import { useAuth } from "@/context/auth-context"

import {
  forgotSchema,
  loginSchema,
  registerSchema,
  resetSchema,
  type ForgotFormData,
  type LoginFormData,
  type RegisterFormData,
  type ResetFormData,
} from "../_schemas/auth.schema"

/**
 * Pós-login/cadastro: volta para a rota que gerou o redirect (?redirect=) ou
 * entra no app. Home e login ficam bloqueados para quem está autenticado
 * (ver proxy.ts).
 */
function destinoAposLogin(): string {
  if (typeof window === "undefined") return "/meus-scans"
  const alvo = new URLSearchParams(window.location.search).get("redirect")
  const interno =
    alvo !== null &&
    alvo.startsWith("/") &&
    !alvo.startsWith("//") &&
    alvo !== "/" &&
    !alvo.startsWith("/auth")
  return interno ? alvo : "/meus-scans"
}

export const useAuthForm = () => {
  const router = useRouter()
  const { login, register } = useAuth()

  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  })

  const registerForm = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  })

  const forgotForm = useForm<ForgotFormData>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  })

  const resetForm = useForm<ResetFormData>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "", confirmPassword: "" },
  })

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: () => {
      toast.success("Login realizado com sucesso")
      router.push(destinoAposLogin())
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível entrar"))
    },
  })

  const registerMutation = useMutation({
    mutationFn: (data: RegisterFormData) =>
      register({
        email: data.email,
        password: data.password,
        name: data.name.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("Conta criada com sucesso")
      router.push(destinoAposLogin())
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível criar a conta"))
    },
  })

  const forgotMutation = useMutation({
    mutationFn: (data: ForgotFormData) => authApi.forgotPassword(data),
    onSuccess: () => {
      toast.success("Link gerado. Leia-o no console do backend (ambiente local).")
      router.push("/auth")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível gerar o link"))
    },
  })

  const resetMutation = useMutation({
    mutationFn: (dados: ResetFormData & { token: string }) =>
      authApi.resetPassword(dados),
    onSuccess: () => {
      toast.success("Senha redefinida com sucesso. Faça login.")
      router.push("/auth")
    },
    onError: (erro) => {
      toast.error(getErrorMessage(erro, "Não foi possível redefinir a senha"))
    },
  })

  return {
    loginForm,
    onLogin: (dados: LoginFormData) => loginMutation.mutate(dados),
    loginLoading: loginMutation.isPending,

    registerForm,
    onRegister: (dados: RegisterFormData) => registerMutation.mutate(dados),
    registerLoading: registerMutation.isPending,

    forgotForm,
    onForgot: (dados: ForgotFormData) => forgotMutation.mutate(dados),
    forgotLoading: forgotMutation.isPending,

    resetForm,
    onReset: (dados: ResetFormData, token: string) =>
      resetMutation.mutate({ ...dados, token }),
    resetLoading: resetMutation.isPending,
  }
}
