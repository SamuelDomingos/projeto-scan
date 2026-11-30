import type {
  FindingSeverity,
  Scan,
  ScanIntensity,
  ScanProfile,
  ScanStatus,
  ScanType,
} from "@/lib/api"

export const STATUS_META: Record<
  ScanStatus,
  { label: string; hint: string; dot: string; text: string; bg: string }
> = {
  QUEUED: {
    label: "Na fila",
    hint: "Aguardando um worker livre",
    dot: "bg-amber-500",
    text: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-500/10",
  },
  RUNNING: {
    label: "Em execução",
    hint: "Ferramentas rodando agora",
    dot: "bg-primary animate-pulse",
    text: "text-primary",
    bg: "bg-primary/10",
  },
  COMPLETED: {
    label: "Concluído",
    hint: "Varredura finalizada",
    dot: "bg-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-500/10",
  },
  FAILED: {
    label: "Falhou",
    hint: "Erro durante a execução",
    dot: "bg-destructive",
    text: "text-destructive",
    bg: "bg-destructive/10",
  },
  CANCELLED: {
    label: "Cancelado",
    hint: "Encerrado pela conta",
    dot: "bg-muted-foreground",
    text: "text-muted-foreground",
    bg: "bg-muted",
  },
}

export const SEVERITY_META: Record<
  FindingSeverity,
  { label: string; className: string; order: number }
> = {
  CRITICAL: {
    label: "Crítica",
    className: "text-severity-critical",
    order: 0,
  },
  HIGH: { label: "Alta", className: "text-severity-high", order: 1 },
  MEDIUM: { label: "Média", className: "text-severity-medium", order: 2 },
  LOW: { label: "Baixa", className: "text-severity-low", order: 3 },
  INFO: { label: "Info", className: "text-severity-info", order: 4 },
}

export const SEVERITY_ORDER: FindingSeverity[] = [
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
  "INFO",
]

export const PROFILE_META: Record<
  ScanProfile,
  { label: string; description: string; ferramentas: string[] }
> = {
  QUICK: {
    label: "Rápido",
    description: "Superfície exposta: subdomínios e hosts vivos.",
    ferramentas: ["subfinder", "httpx"],
  },
  STANDARD: {
    label: "Padrão",
    description: "Superfície + portas e serviços abertos.",
    ferramentas: ["subfinder", "httpx", "nmap"],
  },
  DEEP: {
    label: "Profundo",
    description: "Tudo do padrão + vulnerabilidades conhecidas.",
    ferramentas: ["subfinder", "httpx", "nmap", "nuclei"],
  },
}

export const INTENSITY_META: Record<
  ScanIntensity,
  {
    label: string
    description: string
    ferramentasExtras: string[]
    aviso: string | null
  }
> = {
  light: {
    label: "Leve",
    description:
      "Menos concorrência e timeouts curtos. Ideal para reconhecimento recorrente sem incomodar o alvo.",
    ferramentasExtras: [],
    aviso: null,
  },
  standard: {
    label: "Padrão",
    description:
      "Concorrência equilibrada e profundidade normal de cada ferramenta.",
    ferramentasExtras: [],
    aviso: null,
  },
  aggressive: {
    label: "Agressiva",
    description:
      "Mais concorrência, faixa de portas ampliada e todas as severidades do nuclei.",
    ferramentasExtras: [
      "nmap -sV (faixa ampliada)",
      "nuclei (todas as severidades)",
      "fuzzing de parâmetros",
    ],
    aviso:
      "Aumenta o ruído e a carga no alvo. Exige autorização explícita de testes ativos.",
  },
}

export const SCAN_TYPE_META: Record<ScanType, { label: string; hint: string }> = {
  both: {
    label: "Recon + exploração",
    hint: "Descobre a superfície e testa o que encontrar.",
  },
  active: {
    label: "Completa (agressiva)",
    hint: "Cadeia inteira + DAST, sempre em intensidade agressiva.",
  },
}

export type PipelineStepKey = "subfinder" | "httpx" | "nmap" | "nuclei"

export const PIPELINE_STEPS: {
  key: PipelineStepKey
  label: string
  tool: string
  responde: string
}[] = [
  {
    key: "subfinder",
    label: "Reconhecimento",
    tool: "subfinder",
    responde: "Quais subdomínios existem?",
  },
  {
    key: "httpx",
    label: "Hosts vivos",
    tool: "httpx",
    responde: "Quais respondem HTTP/S?",
  },
  {
    key: "nmap",
    label: "Portas e serviços",
    tool: "nmap",
    responde: "O que está exposto na rede?",
  },
  {
    key: "nuclei",
    label: "Vulnerabilidades",
    tool: "nuclei",
    responde: "O que é explorável agora?",
  },
]

/** Passos previstos pelo perfil (ex.: QUICK não roda nmap/nuclei). */
export function stepsDoPerfil(profile: ScanProfile): PipelineStepKey[] {
  return PROFILE_META[profile].ferramentas as PipelineStepKey[]
}

/** Hora de parede em UTC, curta: `25/11 22:36 UTC`. */
export function formatUtc(value: string | null | undefined): string {
  if (!value) return "—"
  const data = new Date(value)
  if (Number.isNaN(data.getTime())) return "—"
  const formatada = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(data)
  return `${formatada} UTC`
}

/** Duração legível entre dois instantes ISO. */
export function formatDuracao(
  inicio: string | null | undefined,
  fim: string | null | undefined
): string {
  if (!inicio) return "—"
  const ini = new Date(inicio).getTime()
  const ate = fim ? new Date(fim).getTime() : Date.now()
  const segundos = Math.max(0, Math.round((ate - ini) / 1000))
  if (segundos < 60) return `${segundos}s`
  const minutos = Math.floor(segundos / 60)
  const resto = segundos % 60
  if (minutos < 60) return `${minutos}m ${resto}s`
  const horas = Math.floor(minutos / 60)
  return `${horas}h ${minutos % 60}m`
}

/** Progresso estimado (0-100) a partir do status e do passo atual do worker. */
export function progressoDoScan(scan: Pick<Scan, "status" | "stats" | "profile">): number {
  if (scan.status === "COMPLETED") return 100
  if (scan.status === "FAILED" || scan.status === "CANCELLED") return 100

  const stats = scan.stats as { stepAtual?: number } | null | undefined
  const total = stepsDoPerfil(scan.profile).length
  if (scan.status === "QUEUED") return 4
  if (typeof stats?.stepAtual === "number" && total > 0) {
    const fracao = Math.min(1, Math.max(0, stats.stepAtual / total))
    return Math.round(8 + fracao * 88)
  }
  return 45
}

/** Passo em execução deduzido do último evento com `step`. */
export function passoAtual(
  events: { step: string | null }[]
): PipelineStepKey | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const passo = events[i]?.step
    if (passo && PIPELINE_STEPS.some((item) => item.key === passo)) {
      return passo as PipelineStepKey
    }
  }
  return null
}
