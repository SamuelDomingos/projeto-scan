"use client"

import Link from "next/link"
import { Target } from "lucide-react"

import type { ScanIntensity, ScanType } from "@/lib/api"
import {
  INTENSITY_META,
  PIPELINE_STEPS,
  SCAN_TYPE_META,
  stepsDoPerfil,
} from "@/lib/scan"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

/** Resumo lateral: tipo, intensidade e o pipeline completo (perfil DEEP). */
export function ScanPreview({
  scanType,
  intensity,
  enviando,
  desabilitado,
}: {
  scanType: ScanType
  intensity: ScanIntensity
  enviando: boolean
  desabilitado: boolean
}) {
  const intensidade = INTENSITY_META[intensity]
  const tipo = SCAN_TYPE_META[scanType]

  return (
    <aside className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
      <Card size="sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Target className="size-4 text-primary" aria-hidden />
            O que vai rodar
          </CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <ol className="flex flex-col gap-3">
            {stepsDoPerfil("DEEP").map((chave, indice) => {
              const passo = PIPELINE_STEPS.find((item) => item.key === chave)!
              return (
                <li key={chave} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center border border-border font-mono text-[0.625rem] text-muted-foreground">
                    {indice + 1}
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <span className="flex items-center gap-2 text-xs font-medium">
                      {passo.label}
                      <code className="bg-muted px-1 font-mono text-[0.5625rem] text-muted-foreground">
                        {passo.tool}
                      </code>
                    </span>
                    <span className="text-[0.6875rem] text-muted-foreground">
                      {passo.responde}
                    </span>
                  </div>
                </li>
              )
            })}
          </ol>

          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <span className="flex items-center justify-between gap-2">
              <span className="font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase">
                tipo
              </span>
              <span className="font-mono text-[0.625rem] tracking-[0.15em] text-foreground uppercase">
                {tipo.label}
              </span>
            </span>

            <span className="text-[0.6875rem] leading-relaxed text-muted-foreground">
              {tipo.hint}
            </span>

            <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
              perfil fixo · profundo (DEEP)
            </span>
          </div>

          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <span className="flex items-center justify-between gap-2">
              <span className="font-mono text-[0.625rem] tracking-[0.15em] text-muted-foreground uppercase">
                intensidade
              </span>
              <span className="font-mono text-[0.625rem] tracking-[0.15em] text-foreground uppercase">
                {intensidade.label}
              </span>
            </span>

            <span className="text-[0.6875rem] leading-relaxed text-muted-foreground">
              {intensidade.description}
            </span>

            {intensidade.ferramentasExtras.length > 0 && (
              <span className="flex flex-col gap-1">
                <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-destructive uppercase">
                  etapas extras
                </span>

                <span className="flex flex-wrap gap-1">
                  {intensidade.ferramentasExtras.map((extra) => (
                    <code
                      key={extra}
                      className="bg-destructive/10 px-1.5 py-0.5 font-mono text-[0.625rem] text-destructive"
                    >
                      {extra}
                    </code>
                  ))}
                </span>
              </span>
            )}
          </div>

          <div className="border-t border-border pt-3 text-[0.6875rem] leading-relaxed text-muted-foreground">
            O modo (lab/real) é definido no servidor via{" "}
            <code className="font-mono">SCAN_MODE</code>. No modo lab, só alvos
            da allowlist de laboratório executam.
          </div>
        </CardContent>
      </Card>

      <Button type="submit" size="lg" disabled={enviando || desabilitado}>
        {enviando ? "Enfileirando..." : "Iniciar scan"}
      </Button>

      <Button asChild variant="ghost" size="sm">
        <Link href="/meus-scans">Ver histórico</Link>
      </Button>
    </aside>
  )
}
