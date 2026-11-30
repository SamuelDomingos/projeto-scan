import Link from "next/link"
import type { Metadata } from "next"

import { Logo } from "@/components/logo"

import { BrandPanel } from "../_components/brand-panel"
import { AuthBackdrop } from "./_components/auth-backdrop"
import { AuthForm } from "./_components/auth-form"
import type { AuthMode } from "./_schemas/auth.schema"

export const metadata: Metadata = {
  title: "Entrar",
  description:
    "Acesse sua conta Project Scan para executar e acompanhar varreduras de segurança.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  alternates: {
    canonical: null,
  },
}

type SearchParams = Promise<{
  etapa?: string
  token?: string
  redirect?: string
}>

function modoPorEtapa(etapa: string | undefined): AuthMode {
  if (etapa === "cadastrar" || etapa === "recuperar" || etapa === "redefinir") {
    return etapa
  }
  return "entrar"
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const { etapa, token } = await searchParams
  const modo = modoPorEtapa(etapa)

  return (
    <div className="grid min-h-svh grid-cols-1 lg:grid-cols-2">
      <div className="relative flex min-h-svh flex-col overflow-hidden p-6 md:p-10">
        <AuthBackdrop />

        <header className="relative z-10 flex items-center">
          <Link
            href="/"
            className="flex items-center gap-2.5"
            aria-label="Voltar para a página inicial"
          >
            <span className="flex size-9 items-center justify-center border border-border bg-background/70 backdrop-blur-sm">
              <Logo className="size-5" />
            </span>

            <span className="font-heading text-sm font-semibold tracking-widest uppercase">
              Project Scan
            </span>
          </Link>
        </header>

        <main className="relative z-10 flex flex-1 items-center justify-center py-10">
          <AuthForm modo={modo} token={token} />
        </main>

        <footer className="relative z-10 font-mono text-[0.625rem] tracking-[0.2em] text-muted-foreground uppercase">
          © 2026 Project Scan · varredura de segurança
        </footer>
      </div>

      <BrandPanel />
    </div>
  )
}
