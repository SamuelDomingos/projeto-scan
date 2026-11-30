"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Plus, Radar } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { ThemeToggle } from "./theme-toggle"

const TITULOS: { prefixo: string; titulo: string; descricao: string }[] = [
  {
    prefixo: "/novo-scan",
    titulo: "Novo scan",
    descricao: "Defina o alvo e o perfil da varredura",
  },
  {
    prefixo: "/meus-scans",
    titulo: "Meus scans",
    descricao: "Histórico e execução em tempo real",
  },
  {
    prefixo: "/dominios",
    titulo: "Domínios",
    descricao: "Alvos cadastrados e autorização",
  },
  {
    prefixo: "/metricas",
    titulo: "Métricas",
    descricao: "Volume, severidade e evolução",
  },
  {
    prefixo: "/minha-conta",
    titulo: "Minha conta",
    descricao: "Perfil, senha e sessão",
  },
]

export function AppHeader() {
  const pathname = usePathname()
  const atual = TITULOS.find((item) => pathname.startsWith(item.prefixo))

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur">
      <SidebarTrigger />

      <span className="hidden h-5 w-px bg-border sm:block" aria-hidden />

      <div className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-heading text-sm font-semibold tracking-widest uppercase">
          {atual?.titulo ?? "Project Scan"}
        </span>
        <span className="hidden truncate text-[0.6875rem] text-muted-foreground sm:block">
          {atual?.descricao ?? "Varredura de segurança"}
        </span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden items-center gap-1.5 border border-border px-2 py-1 font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase md:flex">
          <Radar className="size-3 text-primary" />
          ferramentas reais
        </span>

        <ThemeToggle />

        <Button asChild size="sm" className={cn(pathname === "/novo-scan" && "hidden")}>
          <Link href="/novo-scan">
            <Plus />
            Novo scan
          </Link>
        </Button>
      </div>
    </header>
  )
}
