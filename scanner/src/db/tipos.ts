export type ScanRow = {
  id: string
  userId: string
  domainId: string
  target: string
  profile: string
  mode: string
  status: string
  intensity: string
  scanType: string
  egress: string
  authorizationConfirmed: boolean
  authorizationExploit: boolean
  /** Autoriza teste de lógica de negócio (pedido inválido, sem cobrança). */
  authorizationBusinessLogic: boolean
  /** Conta de teste autorizada para login automático (null = só padrões). */
  loginUser: string | null
  loginPass: string | null
  /** Segunda conta (menor privilégio) para comparação de autorização/IDOR. */
  loginUser2: string | null
  loginPass2: string | null
  /** Retomada: última etapa pesada concluída (null = do começo). */
  resumeFrom: string | null
  /** Scan original cujos ativos são reaproveitados na retomada. */
  resumeOf: string | null
  domainName: string
}

export type FindingInput = {
  title: string
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO"
  tool: string
  cwe?: string | null
  url?: string | null
  asset?: string | null
  description?: string | null
  evidence?: string | null
  remediation?: string | null
  reproduction?: string | null
  raw?: unknown
}

export type FindingResumo = {
  id: string
  title: string
  severity: string
  tool: string
  url: string | null
  asset: string | null
  description: string | null
  evidence: string | null
}

export type AtivoRow = {
  id: string
  type: string
  value: string
  parentId: string | null
  metadata: unknown
}

export type TipoAtivo =
  | "DOMAIN"
  | "SUBDOMAIN"
  | "IP"
  | "PORT"
  | "URL"
  | "ENDPOINT"
  | "PARAMETER"
  | "TECHNOLOGY"
  | "SECRET"

export type StatusHipotese =
  | "PENDING"
  | "RUNNING"
  | "CONFIRMED"
  | "REJECTED"
  | "SKIPPED"

export type TipoEvidencia = "HTTP" | "COMMAND" | "FILE" | "CALLBACK"

export type StatusTeste = "OK" | "ERROR" | "TIMEOUT" | "BLOCKED"
