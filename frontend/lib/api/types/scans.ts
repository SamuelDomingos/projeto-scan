export type ScanStatus =
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED"

export type ScanMode = "LAB" | "REAL"

export type ScanProfile = "QUICK" | "STANDARD" | "DEEP"

/** Pressão de execução sobre o alvo. `aggressive` exige autorização de exploração. */
export type ScanIntensity = "light" | "standard" | "aggressive"

/**
 * `both` = reconhecimento + exploração; `active` = só DAST (exige aggressive
 * e autorização de exploração).
 */
export type ScanType = "both" | "active"

/** Rota de saída do tráfego, fornecida pelo backend. */
export type EgressOption = {
  value: string
  label: string
  anonymous: boolean
}

export type FindingSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO"

export type FindingStatus = "OPEN" | "CONFIRMED" | "FALSE_POSITIVE" | "MITIGATED"

export type SeverityCounts = Record<FindingSeverity, number>

export type ScanFinding = {
  id: string
  title: string
  severity: FindingSeverity
  status: FindingStatus
  tool: string
  cwe: string | null
  url: string | null
  asset: string | null
  description: string | null
  evidence: string | null
  /** Passos e comandos prontos para reproduzir, gerados pelo worker. */
  reproduction: string | null
  remediation: string | null
  /** Prompt de correção gerado pela análise por IA. */
  aiPrompt: string | null
  /** Comparação com scans anteriores do mesmo domínio. */
  ehNovo?: boolean
  ocorrenciasAnteriores?: number
  primeiraOcorrencia?: string | null
  createdAt: string
}

export type ScanEvent = {
  id: string
  type: string
  step: string | null
  message: string
  severity: string | null
  metadata: Record<string, unknown> | null
  createdAt: string
}

export type AssetType =
  | "DOMAIN"
  | "SUBDOMAIN"
  | "IP"
  | "PORT"
  | "URL"
  | "ENDPOINT"
  | "PARAMETER"
  | "TECHNOLOGY"
  | "SECRET"

/** Item da superfície descoberta: árvore por `parentId`. */
export type ScanAsset = {
  id: string
  parentId: string | null
  type: AssetType
  value: string
  metadata: Record<string, unknown> | null
  createdAt: string
}

export type CoverageResult = "tested" | "clean" | "skipped"

/** Registro de técnica aplicada (ou pulada) contra a superfície. */
export type ScanCoverage = {
  id: string
  technique: string
  result: CoverageResult
  reason: string | null
  createdAt: string
}

export type FindingLinkEndpoint = {
  id: string
  title: string
  severity: FindingSeverity
}

/** Cadeia entre dois achados: A habilita B. */
export type FindingLink = {
  id: string
  relation: string
  rationale: string | null
  fromFinding: FindingLinkEndpoint
  toFinding: FindingLinkEndpoint
}

export type ScanGraph = {
  assets: ScanAsset[]
  coverage: ScanCoverage[]
  links: FindingLink[]
}

export type Scan = {
  id: string
  label: string | null
  target: string
  status: ScanStatus
  mode: ScanMode
  profile: ScanProfile
  intensity: ScanIntensity
  scanType: ScanType
  egress: string
  /**
   * Usuário da conta de teste autorizada. `loginPass` e `loginPass2` nunca são
   * devolvidas pelo backend, por isso não existem aqui.
   */
  loginUser: string | null
  /** Usuário da segunda conta (menor privilégio); senha nunca é devolvida. */
  loginUser2: string | null
  authorizationExploit: boolean
  authorizationBusinessLogic: boolean
  score: number | null
  startedAt: string | null
  finishedAt: string | null
  queuedAt: string
  createdAt: string
  error: string | null
  stats: Record<string, unknown> | null
  domain: { id: string; name: string }
  counts?: SeverityCounts
  /** Metas definidas pelo usuário para este scan. */
  goals?: string[]
}

export type ScanDetail = Omit<Scan, "counts"> & {
  domain: { id: string; name: string; authorizationConfirmed: boolean }
  events: ScanEvent[]
  findings: ScanFinding[]
  /** Amostra de ativos (teto do backend); `assetTotals` traz o total real. */
  assets: ScanAsset[]
  /** Total de ativos por tipo, mesmo quando a amostra é menor. */
  assetTotals?: Partial<Record<AssetType, number>>
  /** Quantos ativos ficaram fora da amostra (o grafo completo vem de `/graph`). */
  assetsTruncated?: number
  coverage: ScanCoverage[]
  findingLinks: FindingLink[]
  aiSummary: string | null
  aiModel: string | null
  aiGeneratedAt: string | null
}

export type AnalysisResult = {
  summary: string
  model: string
  generatedAt: string
  findings: { id: string; explanation?: string; correctionPrompt?: string }[]
}

export type CreateScanRequest = {
  /** Domínio já cadastrado (opcional; alternativa a `domain`). */
  domainId?: string
  /** Hostname digitado livremente. */
  domain?: string
  target?: string
  /** Opcional: o backend assume `DEEP` quando omitido. */
  profile?: ScanProfile
  intensity: ScanIntensity
  scanType: ScanType
  egress: string
  /** Conta de teste autorizada para login automático no alvo (opcional). */
  loginUser?: string
  loginPass?: string
  /** Segunda conta (menor privilégio) para comparação de autorização/IDOR. */
  loginUser2?: string
  loginPass2?: string
  label?: string
  authorizationConfirmed: boolean
  authorizationExploit?: boolean
  authorizationBusinessLogic?: boolean
}

export type RetryScanRequest = {
  /** `restart` roda do zero; `resume` retoma após a última etapa pesada. */
  mode: "restart" | "resume"
}

export type ListScansQuery = {
  status?: ScanStatus
  /** Filtra pelo domínio (memória/histórico do alvo). */
  domainId?: string
  page?: number
  limit?: number
}

export type ListScansResponse = {
  items: Scan[]
  total: number
  page: number
  limit: number
}
