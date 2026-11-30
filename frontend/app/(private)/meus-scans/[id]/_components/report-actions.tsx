"use client"

import { useState } from "react"
import { Download, FileText } from "lucide-react"

import { scansApi } from "@/lib/api"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"

const MARCA_PADRAO = "Project Scan"

/** Relatório do scan: PDF para download e HTML para abrir no navegador. */
export function ReportActions({ scanId }: { scanId: string }) {
  const [marca, setMarca] = useState("")

  const marcaEfetiva = marca.trim() || MARCA_PADRAO

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <FileText className="size-4 text-primary" aria-hidden />
          Relatório
        </CardTitle>
        <CardDescription>
          Gera o documento com os achados, a cobertura e as cadeias deste scan.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <label htmlFor="report-brand" className="flex flex-col gap-1.5">
          <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
            marca no cabeçalho
          </span>
          <Input
            id="report-brand"
            value={marca}
            onChange={(evento) => setMarca(evento.target.value)}
            placeholder={MARCA_PADRAO}
            maxLength={80}
          />
        </label>

        <div className="grid gap-2 sm:grid-cols-2">
          <Button asChild size="sm">
            <a href={scansApi.reportUrl(scanId, "pdf", marcaEfetiva)} download>
              <Download />
              Baixar PDF
            </a>
          </Button>

          <Button asChild variant="outline" size="sm">
            <a
              href={scansApi.reportUrl(scanId, "html", marcaEfetiva)}
              target="_blank"
              rel="noreferrer"
            >
              <FileText />
              Abrir HTML
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
