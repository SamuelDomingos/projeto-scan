export type DomainStatus = "ACTIVE" | "ARCHIVED"

export type DomainScanSummary = {
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED"
  createdAt: string
}

export type Domain = {
  id: string
  name: string
  description: string | null
  status: DomainStatus
  authorizationConfirmed: boolean
  authorizedAt: string | null
  createdAt: string
  updatedAt: string
  _count?: { scans: number }
  scans?: DomainScanSummary[]
}

import type { Scan } from "./scans"

import type { ScanFinding, ScanAsset } from "./scans"

export type DomainFinding = ScanFinding & {
  /** Quantas vezes o mesmo achado apareceu em scans deste domínio. */
  ocorrencias: number
  datas: string[]
  scanIds: string[]
  scan: { label: string | null; target: string }
}

export type DomainDetail = Omit<Domain, "scans"> & {
  scans: Scan[]
  severidades: Record<string, number>
  superficie: {
    urls: number
    endpoints: number
    parametros: number
    portas: number
    tecnologias: string[]
  }
  achados: DomainFinding[]
  totalOcorrencias: number
  assets: ScanAsset[]
}

export type CreateDomainRequest = {
  name: string
  description?: string
  authorizationConfirmed: boolean
}

export type UpdateDomainRequest = {
  description?: string
  authorizationConfirmed?: boolean
}
