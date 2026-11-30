"use client"

import { LogOut, Mail, ShieldCheck } from "lucide-react"

import { formatUtc } from "@/lib/scan"
import { useAuth } from "@/context/auth-context"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

/** Cartão lateral com identidade da conta, papel, criação e saída. */
export function ProfileSummary() {
  const { user, userName, userInitials, logout } = useAuth()

  return (
    <Card size="sm">
      <CardContent className="flex flex-col items-start gap-3">
        <span className="flex size-14 items-center justify-center bg-primary/10 font-mono text-lg font-semibold text-primary">
          {userInitials}
        </span>

        <div className="flex flex-col gap-0.5">
          <span className="font-heading text-lg font-semibold tracking-wide">
            {userName}
          </span>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Mail className="size-3" aria-hidden />
            {user?.email ?? "—"}
          </span>
        </div>

        <div className="flex w-full flex-col gap-2 border-t border-border pt-3 text-xs">
          <span className="flex items-center justify-between gap-2">
            <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
              papel
            </span>
            <span className="font-mono">{user?.role ?? "—"}</span>
          </span>

          <span className="flex items-center justify-between gap-2">
            <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
              membro desde
            </span>
            <span className="font-mono">{formatUtc(user?.createdAt)}</span>
          </span>

          <span className="flex items-center justify-between gap-2">
            <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
              sessão
            </span>
            <span className="flex items-center gap-1 font-mono text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="size-3" aria-hidden />
              ativa
            </span>
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => void logout()}
        >
          <LogOut />
          Encerrar sessão
        </Button>
      </CardContent>
    </Card>
  )
}
