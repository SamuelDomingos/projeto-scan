"use client"

import { ThemeProvider } from "@/components/theme-provider"
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"
import { ReactNode, useState } from "react"
import { Toaster } from "sonner"
import { toast } from "sonner"
import { useTheme } from "next-themes"
import { AuthProvider } from "@/context/auth-context"
import { ApiError } from "@/lib/api"

function AppToaster() {
  const { resolvedTheme } = useTheme()

  return (
    <Toaster
      theme={resolvedTheme as "light" | "dark"}
      position="top-center"
      richColors
    />
  )
}

function criarQueryClient() {
  const notificados = new Set<string>()

  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.meta?.silenciarErro) return

        // Sessão inválida: o http.ts já leva ao login; não exibir erro.
        if (error instanceof ApiError && error.status === 401) return

        const mensagem =
          error instanceof Error && error.message
            ? error.message
            : "Erro ao carregar os dados"

        if (notificados.has(mensagem)) return
        notificados.add(mensagem)
        setTimeout(() => notificados.delete(mensagem), 4000)

        toast.error(mensagem)
      },
    }),
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  })
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(criarQueryClient)

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <AppToaster />
          {children}
        </ThemeProvider>
      </QueryClientProvider>
    </AuthProvider>
  )
}
