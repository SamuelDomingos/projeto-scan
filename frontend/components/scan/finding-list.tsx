"use client"

import * as React from "react"
import { Copy, ExternalLink, ShieldAlert } from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { formatUtc, SEVERITY_META } from "@/lib/scan"
import { Button } from "@/components/ui/button"
import { SeverityBadge } from "@/components/scan/severity-badge"
import type { ScanFinding } from "@/lib/api"

/** Achado individual: severidade, onde, evidência, correção e prompt de IA. */
export function FindingList({
  findings,
  className,
}: {
  findings: ScanFinding[]
  className?: string
}) {
  if (findings.length === 0) {
    return (
      <div className={cn("flex flex-col items-start gap-2 py-6", className)}>
        <ShieldAlert className="size-5 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">
          Nenhum achado registrado neste scan.
        </p>
      </div>
    )
  }

  return (
    <ul className={cn("flex flex-col divide-y divide-border", className)}>
      {findings.map((achado) => (
        <li key={achado.id}>
          <details className="group">
            <summary className="flex cursor-pointer list-none items-start gap-3 py-3 [&::-webkit-details-marker]:hidden">
              <SeverityBadge
                severity={achado.severity}
                className="mt-0.5 w-16 shrink-0"
              />

              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-sm font-medium">{achado.title}</span>

                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <code className="font-mono text-[0.625rem]">{achado.tool}</code>
                  {achado.asset && <span>{achado.asset}</span>}
                  {achado.cwe && <span>{achado.cwe}</span>}
                  {achado.ehNovo === true && (
                    <span className="bg-primary/10 px-1.5 py-0.5 font-mono text-[0.5625rem] font-semibold tracking-[0.15em] text-primary uppercase">
                      novo
                    </span>
                  )}
                  {achado.ehNovo === false && (
                    <span
                      className="font-mono text-[0.5625rem] text-muted-foreground"
                      title={
                        achado.primeiraOcorrencia
                          ? `Visto antes em ${formatUtc(achado.primeiraOcorrencia)}`
                          : undefined
                      }
                    >
                      já conhecido · {achado.ocorrenciasAnteriores ?? 0}x antes
                    </span>
                  )}
                </span>
              </div>

              <span className="font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase group-open:hidden">
                ver
              </span>
              <span className="hidden font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase group-open:inline">
                fechar
              </span>
            </summary>

            <div className="flex flex-col gap-3 pb-4 pl-19">
              {achado.description && (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {achado.description}
                </p>
              )}

              {achado.url && (
                <a
                  href={achado.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-fit items-center gap-1.5 text-xs text-primary underline underline-offset-4"
                >
                  {achado.url}
                  <ExternalLink className="size-3" />
                </a>
              )}

              {achado.reproduction && (
                <ComoReproduzir texto={achado.reproduction} />
              )}

              {achado.evidence && (
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase">
                    evidência
                  </span>
                  <pre className="max-h-64 overflow-auto border border-border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap">
                    {achado.evidence}
                  </pre>
                </div>
              )}

              {achado.remediation && (
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase">
                    correção
                  </span>
                  <p className="text-sm text-muted-foreground">
                    {achado.remediation}
                  </p>
                </div>
              )}

              {achado.aiPrompt && (
                <PromptDeCorrecao texto={achado.aiPrompt} />
              )}

              <span
                className={cn(
                  "text-xs",
                  SEVERITY_META[achado.severity].className
                )}
              >
                Status: {achado.status}
              </span>
            </div>
          </details>
        </li>
      ))}
    </ul>
  )
}

/** Passos de reprodução prontos do worker, com aviso de escopo. */
function ComoReproduzir({ texto }: { texto: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-center justify-between gap-2">
        <span className="font-mono text-[0.625rem] tracking-[0.15em] text-destructive uppercase">
          como reproduzir
        </span>

        <BotaoCopiar texto={texto} />
      </span>

      <pre className="max-h-64 overflow-auto border border-border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap">
        {texto}
      </pre>

      <span className="text-[0.6875rem] text-muted-foreground">
        Use apenas em alvo autorizado.
      </span>
    </div>
  )
}

/** Prompt pronto para colar em uma IA de código, com botão de copiar. */
function PromptDeCorrecao({ texto }: { texto: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-center justify-between gap-2">
        <span className="font-mono text-[0.625rem] tracking-[0.15em] text-primary uppercase">
          prompt de correção (IA)
        </span>

        <BotaoCopiar texto={texto} />
      </span>

      <pre className="max-h-64 overflow-auto border border-border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap">
        {texto}
      </pre>
    </div>
  )
}

/** Botão de copiar com feedback temporário (mesmo padrão em todos os blocos). */
function BotaoCopiar({ texto }: { texto: string }) {
  const [copiado, setCopiado] = React.useState(false)

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
      toast.success("Copiado")
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      toast.error("Não foi possível copiar")
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      onClick={() => void copiar()}
    >
      <Copy className="size-3" />
      {copiado ? "copiado" : "copiar"}
    </Button>
  )
}
