"use client"

import { RefreshCw, Sparkles } from "lucide-react"

import type { ScanDetail } from "@/lib/api"
import { formatUtc } from "@/lib/scan"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

/**
 * Análise assistida por IA: resumo executivo e prioridades. Os prompts de
 * correção aparecem dentro de cada achado.
 */
export function AiAnalysisCard({
  scan,
  gerando,
  onGerar,
}: {
  scan: ScanDetail
  gerando: boolean
  onGerar: () => void
}) {
  const concluido = scan.status === "COMPLETED"

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Sparkles className="size-4 text-primary" aria-hidden />
          Análise com IA
        </CardTitle>
        <CardDescription>
          Resumo executivo e prioridades de correção gerados a partir dos
          achados reais do worker.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {scan.aiSummary ? (
          <>
            <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
              {scan.aiSummary}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
                modelo {scan.aiModel ?? "—"} · {formatUtc(scan.aiGeneratedAt)}
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onGerar}
                disabled={gerando || !concluido}
              >
                <RefreshCw className={gerando ? "animate-spin" : undefined} />
                Regerar
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {concluido
                ? "Nenhuma análise gerada ainda. A IA lê os achados e devolve um resumo executivo, a ordem de correção e um prompt pronto por achado."
                : "A análise fica disponível quando o scan terminar."}
            </p>

            <Button
              type="button"
              size="sm"
              className="w-fit"
              onClick={onGerar}
              disabled={gerando || !concluido}
            >
              <Sparkles className={gerando ? "animate-pulse" : undefined} />
              {gerando ? "Analisando..." : "Gerar análise"}
            </Button>

            <p className="text-[0.6875rem] text-muted-foreground">
              Requer <code className="font-mono">AI_BASE_URL</code> e{" "}
              <code className="font-mono">AI_MODEL</code> no backend (qualquer
              endpoint compatível com OpenAI).
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
