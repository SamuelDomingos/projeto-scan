"use client"

import { ShieldAlert } from "lucide-react"

import type { ScanIntensity, ScanType } from "@/lib/api"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"

/** Confirmação de autorização escrita — bloqueia o envio sem o aceite. */
export function AuthorizationCard({
  marcado,
  onMarcar,
  erro,
  intensidade,
  tipoScan,
  exploracaoMarcada,
  onExploracaoMarcar,
  exploracaoErro,
  negocioMarcado,
  onNegocioMarcar,
}: {
  marcado: boolean
  onMarcar: (valor: boolean) => void
  erro?: string
  intensidade: ScanIntensity
  tipoScan: ScanType
  exploracaoMarcada: boolean
  onExploracaoMarcar: (valor: boolean) => void
  exploracaoErro?: string
  negocioMarcado: boolean
  onNegocioMarcar: (valor: boolean) => void
}) {
  const exigeExploracao =
    intensidade === "aggressive" || tipoScan === "active"

  return (
    <Card className="border border-destructive/40 bg-destructive/5">
      <CardContent className="flex items-start gap-3">
        <ShieldAlert
          className="mt-0.5 size-5 shrink-0 text-destructive"
          aria-hidden
        />

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">Autorização obrigatória</span>
            <span className="text-sm leading-relaxed text-muted-foreground">
              Só execute varredura em alvos que você possui ou tem autorização
              escrita para testar. A confirmação fica gravada com a data no
              registro do scan.
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="authorization"
              className="flex cursor-pointer items-start gap-2.5"
            >
              <Checkbox
                id="authorization"
                checked={marcado}
                onCheckedChange={(valor) => onMarcar(valor === true)}
                aria-invalid={Boolean(erro)}
                className="mt-0.5"
              />
              <span className="text-sm">
                Confirmo que possuo autorização escrita do responsável pelo alvo
                para executar testes de segurança.
              </span>
            </label>

            {erro && <p className="text-sm text-destructive">{erro}</p>}
          </div>

          {exigeExploracao && (
            <div className="flex flex-col gap-1 border-t border-destructive/30 pt-3">
              <label
                htmlFor="authorization-exploit"
                className="flex cursor-pointer items-start gap-2.5"
              >
                <Checkbox
                  id="authorization-exploit"
                  checked={exploracaoMarcada}
                  onCheckedChange={(valor) =>
                    onExploracaoMarcar(valor === true)
                  }
                  aria-invalid={Boolean(exploracaoErro)}
                  className="mt-0.5"
                />
                <span className="flex flex-col gap-1 text-sm">
                  <span className="font-medium text-destructive">
                    Autorizo testes ativos
                  </span>
                  <span className="leading-relaxed text-muted-foreground">
                    A intensidade agressiva envia payloads de verificação e pode
                    alterar dados, derrubar serviço ou gerar indisponibilidade.
                    Confirmo que tenho autorização específica para exploração e
                    que o alvo não é produção crítica.
                  </span>
                </span>
              </label>

              {exploracaoErro && (
                <p className="text-sm text-destructive">{exploracaoErro}</p>
              )}

              {exploracaoMarcada && (
                <label
                  htmlFor="authorization-business-logic"
                  className="mt-2 flex cursor-pointer items-start gap-2.5"
                >
                  <Checkbox
                    id="authorization-business-logic"
                    checked={negocioMarcado}
                    onCheckedChange={(valor) => onNegocioMarcar(valor === true)}
                    className="mt-0.5"
                  />
                  <span className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">
                      Autorizo teste de lógica de negócio
                    </span>
                    <span className="leading-relaxed text-muted-foreground">
                      Verifica paywall de conteúdo pago (HEAD, sem baixar) e
                      envia pedidos de teste com item/preço inválidos para
                      conferir se o servidor recalcula. Nunca conclui pagamento.
                    </span>
                  </span>
                </label>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
