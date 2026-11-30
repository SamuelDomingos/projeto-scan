/**
 * Formato de erro devolvido pela API (normalizado no backend).
 */
export type ApiErrorBody = {
  statusCode?: number
  message?: string | string[]
  error?: string
  detail?: string
}
