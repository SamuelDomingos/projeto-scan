"use client"

import { useQuery } from "@tanstack/react-query"

import { metricsApi } from "@/lib/api"

export function useMetricas() {
  return useQuery({
    queryKey: ["metrics", "summary"],
    queryFn: () => metricsApi.summary(),
  })
}
