import { apiFetch } from "../http"
import type {
  CreateDomainRequest,
  Domain,
  DomainDetail,
  UpdateDomainRequest,
} from "../types"

export const domainsApi = {
  list: () => apiFetch<Domain[]>("/v1/domains"),

  detail: (id: string) => apiFetch<DomainDetail>(`/v1/domains/${id}`),

  create: (data: CreateDomainRequest) =>
    apiFetch<Domain>("/v1/domains", { method: "POST", body: data }),

  update: (id: string, data: UpdateDomainRequest) =>
    apiFetch<Domain>(`/v1/domains/${id}`, { method: "PATCH", body: data }),

  remove: (id: string) =>
    apiFetch<void>(`/v1/domains/${id}`, { method: "DELETE" }),
}
