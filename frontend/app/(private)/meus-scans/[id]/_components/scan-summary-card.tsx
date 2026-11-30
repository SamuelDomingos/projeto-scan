"use client"

import type { ScanDetail } from "@/lib/api"
import { INTENSITY_META, SCAN_TYPE_META, stepsDoPerfil } from "@/lib/scan"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
        {rotulo}
      </span>
      <span className="font-mono text-xs">{valor}</span>
    </div>
  )
}

/** Dados objetivos do scan: score, status, modo e ferramentas usadas. */
export function ScanSummaryCard({ scan }: { scan: ScanDetail }) {
  return (
    <div className="flex flex-col gap-6">
      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">Resumo</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 text-xs">
          <Linha rotulo="Score" valor={scan.score !== null ? String(scan.score) : "—"} />
          <Linha rotulo="Status" valor={scan.status} />
          <Linha rotulo="Modo" valor={scan.mode} />
          <Linha
            rotulo="Tipo"
            valor={SCAN_TYPE_META[scan.scanType]?.label ?? scan.scanType}
          />
          <Linha
            rotulo="Intensidade"
            valor={INTENSITY_META[scan.intensity]?.label ?? scan.intensity}
          />
          <Linha rotulo="Rede de saída" valor={scan.egress} />
          <Linha rotulo="Autorização" valor="confirmada" />
          <Linha
            rotulo="Exploração"
            valor={scan.authorizationExploit ? "autorizada" : "não autorizada"}
          />
          <Linha rotulo="Achados" valor={String(scan.findings.length)} />
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">Ferramentas</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-wrap gap-1.5">
          {stepsDoPerfil(scan.profile).map((chave) => (
            <code
              key={chave}
              className="bg-muted px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground"
            >
              {chave}
            </code>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
