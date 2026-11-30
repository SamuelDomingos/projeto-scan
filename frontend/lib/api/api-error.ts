import type { ApiErrorBody } from "./types"

export class ApiError extends Error {
  readonly status: number
  readonly body?: ApiErrorBody

  constructor(status: number, message: string, body?: ApiErrorBody) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.body = body
  }
}

/** Extrai uma mensagem legível de qualquer erro (ApiError, Error ou desconhecido). */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const { detail, message } = error.body ?? {}
    if (typeof detail === "string" && detail.trim()) return detail
    if (Array.isArray(message)) return message[0] ?? fallback
    if (typeof message === "string" && message.trim()) return message
    return error.message || fallback
  }

  if (error instanceof Error && error.message) return error.message

  return fallback
}
