"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import {
  authApi,
  type LoginRequest,
  type RegisterRequest,
  type User,
} from "@/lib/api"

type AuthContextType = {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (data: LoginRequest) => Promise<User>
  register: (data: RegisterRequest) => Promise<User>
  logout: () => Promise<void>
  reload: () => Promise<void>
  userName: string
  userInitials: string
  avatar: string
}

const AuthContext = React.createContext<AuthContextType | undefined>(undefined)

function nomeExibicao(user: User | null): string {
  if (!user) return "Usuário"
  return user.name?.trim() || user.email.split("@")[0] || "Usuário"
}

function iniciais(user: User | null): string {
  const base = user?.name?.trim() || user?.email?.split("@")[0] || ""
  const partes = base
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
  const valor = partes.map((parte) => parte[0]?.toUpperCase()).join("")
  return valor || "U"
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [user, setUser] = React.useState<User | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)

  const reload = React.useCallback(async () => {
    try {
      const resposta = await authApi.me()
      setUser(resposta.user)
    } catch {
      setUser(null)
    }
  }, [])

  // Carrega a sessão atual ao montar (o apiFetch renova o token se preciso).
  React.useEffect(() => {
    let ativo = true
    void (async () => {
      try {
        const resposta = await authApi.me()
        if (ativo) setUser(resposta.user)
      } catch {
        if (ativo) setUser(null)
      } finally {
        if (ativo) setIsLoading(false)
      }
    })()
    return () => {
      ativo = false
    }
  }, [])

  const login = React.useCallback(async (data: LoginRequest) => {
    const resposta = await authApi.login(data)
    setUser(resposta.user)
    return resposta.user
  }, [])

  const register = React.useCallback(async (data: RegisterRequest) => {
    const resposta = await authApi.register(data)
    setUser(resposta.user)
    return resposta.user
  }, [])

  const logout = React.useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      setUser(null)
      router.push("/auth")
      router.refresh()
    }
  }, [router])

  const valor: AuthContextType = {
    user,
    isLoading,
    isAuthenticated: Boolean(user),
    login,
    register,
    logout,
    reload,
    userName: nomeExibicao(user),
    userInitials: iniciais(user),
    avatar: user?.image ?? "",
  }

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const contexto = React.useContext(AuthContext)
  if (!contexto) {
    throw new Error("useAuth must be used inside AuthProvider")
  }
  return contexto
}
