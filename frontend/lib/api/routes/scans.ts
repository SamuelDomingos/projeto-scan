import { apiFetch } from "../http"
import type {
  AnalysisResult,
  CreateScanRequest,
  EgressOption,
  ListScansQuery,
  ListScansResponse,
  Scan,
  ScanDetail,
  ScanGraph,
  RetryScanRequest,
} from "../types"

export type ReportFormat = "html" | "pdf"

export const scansApi = {
  create: (data: CreateScanRequest) =>
    apiFetch<Scan>("/v1/scans", { method: "POST", body: data }),

  list: (query: ListScansQuery = {}) => {
    const params = new URLSearchParams()
    if (query.status) params.set("status", query.status)
    if (query.page) params.set("page", String(query.page))
    if (query.limit) params.set("limit", String(query.limit))
    const qs = params.toString()
    return apiFetch<ListScansResponse>(`/v1/scans${qs ? `?${qs}` : ""}`)
  },

  detail: (id: string) => apiFetch<ScanDetail>(`/v1/scans/${id}`),

  cancel: (id: string) =>
    apiFetch<Scan>(`/v1/scans/${id}/cancel`, { method: "POST" }),

  /** Repetir scan: do começo ou retomando a superfície descoberta. */
  retry: (id: string, data: RetryScanRequest) =>
    apiFetch<Scan>(`/v1/scans/${id}/retry`, { method: "POST", body: data }),

  analyze: (id: string) =>
    apiFetch<AnalysisResult>(`/v1/scans/${id}/analysis`, { method: "POST" }),

  /** Rotas de saída disponíveis (nomes vêm do servidor). */
  egressOptions: () =>
    apiFetch<{ options: EgressOption[] }>("/v1/scans/egress-options"),

  graph: (id: string) => apiFetch<ScanGraph>(`/v1/scans/${id}/graph`),

  /**
   * URL same-origin do relatório. O download usa o cookie de sessão; por isso
   * é um link direto (não passa pelo `apiFetch`, que espera JSON).
   */
  reportUrl: (id: string, format: ReportFormat, brand?: string) => {
    const params = new URLSearchParams({ format })
    const marca = brand?.trim()
    if (marca) params.set("brand", marca)
    return `/api/v1/scans/${id}/report?${params.toString()}`
  },
}
