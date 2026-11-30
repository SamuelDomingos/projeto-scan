import type { FindingSeverity, ScanStatus } from "./scans"

export type MetricsSummary = {
  totalScans: number
  totalDomains: number
  scansByStatus: Record<ScanStatus, number>
  findingsBySeverity: Record<FindingSeverity, number>
  averageScore: number
  scansPerDay: { date: string; total: number }[]
}
