"use client"

import type { ScanStatus } from "@/lib/api"
import { useDominios } from "@/hooks/use-domains"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

export const FILTROS: { valor: "TODOS" | ScanStatus; label: string }[] = [
  { valor: "TODOS", label: "Todos" },
  { valor: "RUNNING", label: "Em execução" },
  { valor: "QUEUED", label: "Na fila" },
  { valor: "COMPLETED", label: "Concluídos" },
  { valor: "FAILED", label: "Falhas" },
]

export function ScanFilters({
  valor,
  onMudar,
  dominioId,
  onMudarDominio,
}: {
  valor: "TODOS" | ScanStatus
  onMudar: (valor: "TODOS" | ScanStatus) => void
  dominioId: string
  onMudarDominio: (dominioId: string) => void
}) {
  const dominios = useDominios()
  const lista = dominios.data ?? []

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Tabs
        value={valor}
        onValueChange={(novo) => onMudar(novo as "TODOS" | ScanStatus)}
      >
        <TabsList>
          {FILTROS.map((item) => (
            <TabsTrigger key={item.valor} value={item.valor}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Select
        value={dominioId || "TODOS"}
        onValueChange={(novo) => onMudarDominio(novo === "TODOS" ? "" : novo)}
      >
        <SelectTrigger className="w-[220px]" aria-label="Filtrar por domínio">
          <SelectValue placeholder="Todos os domínios" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="TODOS">Todos os domínios</SelectItem>
          {lista.map((dominio) => (
            <SelectItem key={dominio.id} value={dominio.id}>
              {dominio.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
