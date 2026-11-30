import { Check, CircleDashed, Loader2, SkipForward, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { formatUtc, PIPELINE_STEPS, type PipelineStepKey } from "@/lib/scan"
import type { ScanEvent, ScanStatus } from "@/lib/api"

type Estado = "concluido" | "atual" | "pendente" | "falhou" | "retomado"

const ESTADO_META: Record<Estado, { label: string; className: string }> = {
  concluido: { label: "concluído", className: "text-primary" },
  atual: { label: "em execução", className: "text-primary" },
  pendente: { label: "pendente", className: "text-muted-foreground" },
  falhou: { label: "falhou", className: "text-destructive" },
  retomado: { label: "retomado", className: "text-muted-foreground" },
}

/**
 * Linha do tempo do pipeline. Cada passo responde uma pergunta concreta
 * ("onde" e "o que") e mostra estado, eventos e a última mensagem do worker.
 */
export function StepTimeline({
  steps,
  atual,
  status,
  events = [],
  className,
}: {
  steps: PipelineStepKey[]
  atual: PipelineStepKey | null
  status: ScanStatus
  events?: ScanEvent[]
  className?: string
}) {
  const indiceAtual = atual ? steps.indexOf(atual) : -1

  return (
    <ol className={cn("flex flex-col", className)}>
      {steps.map((chave, indice) => {
        const passo = PIPELINE_STEPS.find((item) => item.key === chave)!
        const eventosDoPasso = events.filter((evento) => evento.step === chave)
        const ultimo = eventosDoPasso[eventosDoPasso.length - 1]

        let estado: Estado = "pendente"

        // Etapa pulada por retomada tem evento próprio: mostra "retomado" em vez
        // de "pendente" (senão o Andamento parece zerado depois de um retry).
        if (ultimo?.type === "step.skipped") {
          estado = "retomado"
        } else if (status === "COMPLETED") {
          estado = "concluido"
        } else if (status === "FAILED" && indice === indiceAtual) {
          estado = "falhou"
        } else if (indiceAtual >= 0 && indice < indiceAtual) {
          estado = "concluido"
        } else if (indice === indiceAtual) {
          estado = status === "RUNNING" ? "atual" : "concluido"
        }

        const meta = ESTADO_META[estado]
        // A linha só vai até o próximo node; o último passo não tem conector.
        const temProximo = indice < steps.length - 1

        return (
          <li
            key={chave}
            className="relative flex items-stretch gap-4 pb-6 last:pb-0"
            aria-current={estado === "atual" ? "step" : undefined}
          >
            <div className="relative flex w-6 shrink-0 justify-center">
              {temProximo && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-6 bottom-0 w-px",
                    estado === "concluido" ? "bg-primary/40" : "bg-border"
                  )}
                />
              )}

              <span
                className={cn(
                  "relative z-10 flex size-6 items-center justify-center border bg-background",
                  estado === "concluido" &&
                    "border-primary/40 bg-primary/10 text-primary",
                  estado === "atual" &&
                    "border-primary bg-primary text-primary-foreground",
                  estado === "falhou" &&
                    "border-destructive bg-destructive/10 text-destructive",
                  estado === "pendente" &&
                    "border-border text-muted-foreground",
                  estado === "retomado" &&
                    "border-border bg-muted/40 text-muted-foreground"
                )}
              >
                {estado === "concluido" && <Check className="size-3.5" />}
                {estado === "retomado" && <SkipForward className="size-3.5" />}
                {estado === "atual" && (
                  <Loader2 className="size-3.5 animate-spin" />
                )}
                {estado === "falhou" && <X className="size-3.5" />}
                {estado === "pendente" && (
                  <CircleDashed className="size-3.5" />
                )}
              </span>
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  className={cn(
                    "text-sm font-medium",
                    estado === "pendente" && "text-muted-foreground"
                  )}
                >
                  {passo.label}
                </span>

                <code className="bg-muted px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground">
                  {passo.tool}
                </code>

                <span
                  className={cn(
                    "ml-auto font-mono text-[0.5625rem] tracking-[0.15em] uppercase",
                    meta.className
                  )}
                >
                  {meta.label}
                </span>
              </div>

              <span className="text-xs text-muted-foreground">
                {passo.responde}
              </span>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/60 pt-1.5 font-mono text-[0.625rem] text-muted-foreground">
                <span className="shrink-0">
                  {eventosDoPasso.length}{" "}
                  {eventosDoPasso.length === 1 ? "evento" : "eventos"}
                </span>

                {ultimo ? (
                  <>
                    <span className="text-border">/</span>
                    <span
                      className="max-w-full min-w-0 flex-1 truncate"
                      title={ultimo.message}
                    >
                      {ultimo.message}
                    </span>
                    <span className="shrink-0 text-border">/</span>
                    <span className="shrink-0">
                      {formatUtc(ultimo.createdAt)}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground/70">
                    sem mensagens ainda
                  </span>
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
