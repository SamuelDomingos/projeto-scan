import { Card, CardContent } from "@/components/ui/card"

export function MetricCard({
  rotulo,
  valor,
  detalhe,
  Icone,
}: {
  rotulo: string
  valor: string
  detalhe: string
  Icone: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-2">
        <span className="flex items-center justify-between font-mono text-[0.5625rem] tracking-[0.18em] text-muted-foreground uppercase">
          {rotulo}
          <Icone className="size-4 text-primary" />
        </span>

        <span className="font-heading text-3xl font-semibold tracking-wide">
          {valor}
        </span>

        <span className="text-xs text-muted-foreground">{detalhe}</span>
      </CardContent>
    </Card>
  )
}
