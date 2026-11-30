"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BarChart3,
  Globe,
  ListChecks,
  LogOut,
  Plus,
  UserRound,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { Logo } from "@/components/logo"
import { useAuth } from "@/context/auth-context"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
} from "@/components/ui/sidebar"

const ITENS = [
  { href: "/novo-scan", label: "Novo scan", Icone: Plus },
  { href: "/meus-scans", label: "Meus scans", Icone: ListChecks },
  { href: "/dominios", label: "Domínios", Icone: Globe },
  { href: "/metricas", label: "Métricas", Icone: BarChart3 },
  { href: "/minha-conta", label: "Minha conta", Icone: UserRound },
]

export function AppSidebar() {
  const pathname = usePathname()
  const { userName, userInitials, logout } = useAuth()

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/meus-scans" className="flex items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center border border-border bg-primary/10">
                  <Logo className="size-5" />
                </span>
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="font-heading text-sm font-semibold tracking-widest uppercase">
                    Project Scan
                  </span>
                  <span className="font-mono text-[0.5625rem] tracking-[0.2em] text-muted-foreground uppercase">
                    security ops
                  </span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="font-mono text-[0.5625rem] tracking-[0.2em] uppercase">
            Operação
          </SidebarGroupLabel>

          <SidebarGroupContent>
            <SidebarMenu>
              {ITENS.map(({ href, label, Icone }) => {
                const ativo =
                  pathname === href || pathname.startsWith(`${href}/`)

                return (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton asChild isActive={ativo} tooltip={label}>
                      <Link href={href}>
                        <Icone />
                        <span>{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-2 px-2 py-1.5 group-data-[collapsible=icon]:hidden">
              <span className="flex size-7 shrink-0 items-center justify-center bg-primary/10 font-mono text-[0.625rem] font-semibold text-primary">
                {userInitials}
              </span>

              <div className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-xs font-medium">{userName}</span>
                <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
                  sessão ativa
                </span>
              </div>
            </div>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => void logout()} tooltip="Sair">
              <LogOut />
              <span>Sair</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
