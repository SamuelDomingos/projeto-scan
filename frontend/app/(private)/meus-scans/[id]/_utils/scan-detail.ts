import type { ScanFinding, SeverityCounts } from "@/lib/api"

/** Conta achados por severidade (o detalhe não traz o resumo pronto). */
export function contarSeveridades(findings: ScanFinding[]): SeverityCounts {
  const contagem: SeverityCounts = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
    INFO: 0,
  }

  for (const achado of findings) contagem[achado.severity] += 1
  return contagem
}
