"use client"

import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import * as React from "react"

import { Button } from "@/components/ui/button"

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const [montado, setMontado] = React.useState(false)

  React.useEffect(() => setMontado(true), [])

  const escuro = resolvedTheme === "dark"

  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      onClick={() => setTheme(escuro ? "light" : "dark")}
      aria-label={montado ? (escuro ? "Ativar tema claro" : "Ativar tema escuro") : "Alternar tema"}
      disabled={!montado}
    >
      {montado && escuro ? <Sun /> : <Moon />}
    </Button>
  )
}
