"use client"

import { AlertTriangle, Route } from "lucide-react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { useEgressOptions } from "../_hooks/use-egress-options"

/**
 * Interruptor de anonimato. Ligado = rota anônima configurada no servidor
 * (Tor); desligado = conexão direta. O valor é repassado cru ao backend.
 */
export function EgressSwitch({
  valor,
  onSelecionar,
  erro,
}: {
  valor: string
  onSelecionar: (valor: string) => void
  erro?: string
}) {
  const egress = useEgressOptions()
  const opcoes = egress.data?.options ?? []
  const anonima = opcoes.find((opcao) => opcao.anonymous)
  const disponivel = Boolean(anonima)
  const ligado = valor !== "direct" && Boolean(valor)

  const alternar = (ativo: boolean) => {
    if (!ativo) {
      onSelecionar("direct")
      return
    }

    onSelecionar(anonima?.value ?? "tor")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Route className="size-4 text-primary" aria-hidden />
          Rede de saída
        </CardTitle>
        <CardDescription>
          Conexão direta ou rota anônima (Tor). A escolha é gravada no scan.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4 border border-border p-3">
          <div className="flex flex-col gap-0.5">
            <Label htmlFor="egress-anonimo" className="text-sm">
              Navegar anônimo
            </Label>
            <span className="text-xs text-muted-foreground">
              {ligado
                ? `Tráfego via saída anônima (${valor}).`
                : "Tráfego direto do worker."}
            </span>
          </div>

          <Switch
            id="egress-anonimo"
            checked={ligado}
            onCheckedChange={alternar}
            disabled={egress.isLoading || (!disponivel && !ligado)}
            aria-invalid={Boolean(erro)}
          />
        </div>

        {!disponivel && !egress.isLoading && (
          <p className="text-xs text-muted-foreground">
            Saída anônima não configurada no servidor (defina{" "}
            <code className="font-mono">SCAN_PROXIES</code> no backend).
          </p>
        )}

        {erro && <p className="text-sm text-destructive">{erro}</p>}

        {egress.isError && (
          <p className="text-sm text-destructive">
            Não foi possível carregar as rotas de saída.
          </p>
        )}

        <div className="flex items-start gap-2 border border-amber-500/30 bg-amber-500/5 p-2.5 text-[0.6875rem] leading-relaxed">
          <AlertTriangle
            className="mt-0.5 size-3 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden
          />
          <span className="text-muted-foreground">
            Anonimato não é garantido; ferramentas sem suporte a proxy (nmap,
            subfinder, dnsx, whatweb) são puladas.
          </span>
        </div>
      </CardContent>
    </Card>
  )
}
