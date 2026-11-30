"use client"

import type { ScanDetail } from "@/lib/api"
import { passoAtual, stepsDoPerfil } from "@/lib/scan"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { StepTimeline } from "@/components/scan/step-timeline"

/** Timeline do pipeline com o passo atual e as perguntas de cada etapa. */
export function PipelineCard({ scan }: { scan: ScanDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Andamento</CardTitle>
        <CardDescription>
          Passo atual deduzido do último evento do worker. Em retomada, etapas
          já concluídas aparecem como retomadas.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <StepTimeline
          steps={stepsDoPerfil(scan.profile)}
          atual={passoAtual(scan.events)}
          status={scan.status}
          events={scan.events}
        />
      </CardContent>
    </Card>
  )
}
