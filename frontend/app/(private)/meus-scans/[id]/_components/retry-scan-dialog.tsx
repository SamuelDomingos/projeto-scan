"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { FastForward, Play, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useRepetirScan } from "@/hooks/use-scans"

/**
 * Repetição de scan: cria um NOVO scan (mesmo alvo/configuração) e leva a
 * pessoa para ele. Duas opções explícitas:
 *  - do começo (recon → crawl → nuclei → DAST);
 *  - de onde parou (reaproveita a superfície e pula etapas pesadas).
 */
export function RetryScanDialog({ scanId }: { scanId: string }) {
  const [aberto, setAberto] = useState(false)
  const router = useRouter()
  const repetir = useRepetirScan(scanId)

  const executar = (mode: "restart" | "resume") =>
    repetir.mutate(mode, {
      onSuccess: (novo) => {
        setAberto(false)
        router.push(`/meus-scans/${novo.id}`)
      },
    })

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <RotateCcw />
          Tentar novamente
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Repetir scan</DialogTitle>
          <DialogDescription>
            Um novo scan é criado com o mesmo alvo e a mesma configuração. O
            histórico atual não é alterado.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => executar("restart")}
            disabled={repetir.isPending}
            className="flex items-start gap-3 border border-border bg-muted/30 p-3 text-left transition-colors hover:border-primary/50 disabled:opacity-50"
          >
            <Play className="mt-0.5 size-4 text-primary" aria-hidden />
            <span className="flex flex-col gap-1">
              <span className="text-sm font-medium">Do começo</span>
              <span className="text-xs text-muted-foreground">
                Roda recon, crawl, nuclei e DAST de novo. Use quando a falha
                pode ter vindo da coleta.
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => executar("resume")}
            disabled={repetir.isPending}
            className="flex items-start gap-3 border border-border bg-muted/30 p-3 text-left transition-colors hover:border-primary/50 disabled:opacity-50"
          >
            <FastForward className="mt-0.5 size-4 text-primary" aria-hidden />
            <span className="flex flex-col gap-1">
              <span className="text-sm font-medium">De onde parou</span>
              <span className="text-xs text-muted-foreground">
                Reaproveita URLs, parâmetros e tecnologias já descobertos e pula
                as etapas pesadas concluídas. Ideal para falha no DAST/checks.
              </span>
            </span>
          </button>
        </div>

        <p className="font-mono text-[0.625rem] text-muted-foreground">
          {repetir.isPending
            ? "enfileirando…"
            : "o novo scan aparece em Meus Scans com o sufixo · retry"}
        </p>
      </DialogContent>
    </Dialog>
  )
}
