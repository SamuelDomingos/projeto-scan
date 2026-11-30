import { apiFetch } from "../http"
import type { MetricsSummary } from "../types"

export const metricsApi = {
  summary: () => apiFetch<MetricsSummary>("/v1/metrics/summary"),
}
