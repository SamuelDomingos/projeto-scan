"use client"

import Link from "next/link"
import { ListChecks } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

export function ScansEmpty() {
  return (
    <Card className="border border-dashed border-border bg-transparent">
      <CardContent className="flex flex-col items-start gap-3 py-10">
        <ListChecks className="size-6 text-muted-foreground" aria-hidden />
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">Nenhum scan neste filtro</span>
          <span className="text-sm text-muted-foreground">
            Crie um novo scan para começar a mapear sua superfície de ataque.
          </span>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/novo-scan">Criar scan</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
