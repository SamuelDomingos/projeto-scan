import type { FindingInput } from "../db"

export const MAX_POST_LOGIN = 5
export const MAX_FERRAMENTAS_AGENTE = 2
export const OBSERVACAO_MAX = 1_600

export type AcaoHttp = {
  tipo: "http"
  metodo?: string
  url?: string
  cabecalhos?: Record<string, string>
  corpo?: string
  seguirRedirect?: boolean
}

export type AcaoFerramenta = {
  tipo: "ferramenta"
  ferramenta?: string
  args?: unknown
}

export type AcaoFim = {
  tipo: "fim"
  sucesso?: boolean
  cookie?: string
  motivo?: string
  credencial?: string
  dados?: unknown
}

export type AcaoAchado = {
  tipo: "achado"
  titulo?: string
  severidade?: string
  cwe?: string
  url?: string
  descricao?: string
  /** Trecho real da observação (status/corpo/saída) desta mesma rodada. */
  evidencia?: string
}

export type AcaoAgente = AcaoHttp | AcaoFerramenta | AcaoFim | AcaoAchado

export type ResultadoAgente = {
  sucesso: boolean
  cookie: string | null
  motivo: string
  credencial: string | null
  dados: unknown
  passos: number
  postLogin: number
  /** Achados reportados pela IA com evidência observada na rodada. */
  achados: FindingInput[]
  historico: string[]
}

export type EstadoAgente = {
  cookies: Map<string, string>
  postLogin: number
  ferramentas: number
  maxFerramentas: number
  achados: FindingInput[]
  historico: string[]
  ultimoHost: string | null
  /** Host dono do cookie herdado da sessão do scan (login automático). */
  cookieHost: string | null
  /** Assinaturas de requisições HTTP já executadas (anti-loop). */
  requisicoesExecutadas: Set<string>
  /** Contador de bloqueios WAF consecutivos (backoff). */
  wafConsecutivos: number
  /** Últimas assinaturas de resposta (detecção de WAF estático). */
  respostasRecentes: string[]
  /** Histórico comportamental (status+tamanho+url) para detecção de WAF estático. */
  historicoComportamento: Array<{ status: number; tamanho: number; url: string }>
}

export function novoEstado(maxFerramentas = MAX_FERRAMENTAS_AGENTE): EstadoAgente {
  return {
    cookies: new Map(),
    postLogin: 0,
    ferramentas: 0,
    maxFerramentas: Math.max(0, Math.min(maxFerramentas, 6)),
    achados: [],
    historico: [],
    ultimoHost: null,
    cookieHost: null,
    requisicoesExecutadas: new Set(),
    wafConsecutivos: 0,
    respostasRecentes: [],
    historicoComportamento: [],
  }
}

/** Cookie jar em formato de header. */
export function cookieJar(estado: { cookies: Map<string, string> }): string {
  return [...estado.cookies.entries()].map(([nome, valor]) => `${nome}=${valor}`).join("; ")
}

export function absorverCookies(estado: EstadoAgente, setCookie: string[]): void {
  for (const item of setCookie) {
    const [par] = item.split(";")
    const separador = par?.indexOf("=") ?? -1
    if (!par || separador <= 0) continue
    const nome = par.slice(0, separador).trim()
    const valor = par.slice(separador + 1).trim()
    if (!nome) continue
    estado.cookies.set(nome, valor)
  }
}

export function texto(valor: unknown, maximo: number): string {
  return String(valor ?? "").slice(0, maximo)
}
