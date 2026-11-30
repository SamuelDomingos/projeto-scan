import { randomBytes } from "node:crypto"
import type { Contexto } from "../pipeline"

export const TIMEOUT = 10_000
export const MAX_FORMULARIOS_CSRF = 5
export const MAX_ALVOS_IDOR = 3
export const MAX_ALVOS_DOM = 2
export const MAX_UPLOADS = 1
export const MAX_ARMAZENADO = 4

export const MARCADOR_TOKEN = /token|csrf|xsrf|nonce|authenticity|_wpnonce/i
export const MARCADOR_NEGADO =
  /forbidden|unauthorized|acesso negado|permissão negada|permission denied|not allowed|403/i
export const PARAMETRO_OBJETO = /^(\d{1,12}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i
export const NOME_OBJETO = /^(id|uid|pid|user|usuario|account|conta|order|pedido|invoice|doc|file|item|profile|perfil|objeto)$/i
export const SINAL_DE_DADOS =
  /email|username|user_name|nome|name|account|conta|address|endereco|phone|telefone|invoice|order|profile|perfil|avatar|criado|created/i

export function autorizado(ctx: Contexto): boolean {
  return (
    (ctx.scan.intensity || "").toLowerCase() === "aggressive" &&
    ctx.scan.authorizationExploit &&
    ctx.scan.authorizationConfirmed
  )
}

export function segredo(): string {
  return randomBytes(4).toString("hex")
}
