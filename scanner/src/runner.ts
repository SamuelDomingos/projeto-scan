import { access } from "node:fs/promises"
import { isAbsolute } from "node:path"

import { inserirTestRun, type StatusTeste } from "./db"
import { binario, executar } from "./tools"

/**
 * Allowlist fixa do motor. Nenhum nome de binário vem do banco, da IA ou do
 * usuário: só o que está aqui pode ser executado. O spawn é sempre com array
 * de argumentos, nunca com shell.
 */
export const FERRAMENTAS_PERMITIDAS = [
  "subfinder",
  "dnsx",
  "naabu",
  "nmap",
  "httpx",
  "whatweb",
  "katana",
  "ffuf",
  "nuclei",
  "sqlmap",
  "dalfox",
  "commix",
  "chromium",
  "testssl",
  "wafw00f",
  "dnsrecon",
  "gau",
  "retire",
  "trufflehog",
  "gitleaks",
  "semgrep",
  "osv-scanner",
  "feroxbuster",
  "arjun",
  "nikto",
  "wpscan",
  "zaproxy",
] as const

export type Ferramenta = (typeof FERRAMENTAS_PERMITIDAS)[number]

const PERMITIDAS = new Set<string>(FERRAMENTAS_PERMITIDAS)
const LIMITE_SAIDA = 200_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export type ResultadoExecucao = {
  tool: Ferramenta
  status: StatusTeste
  exitCode: number | null
  stdout: string
  stderr: string
  durationMs: number
  testRunId: string
}

export class FerramentaNaoPermitidaError extends Error {
  constructor(tool: string) {
    super(`Ferramenta "${tool}" não está na allowlist do worker.`)
    this.name = "FerramentaNaoPermitidaError"
  }
}

function truncar(texto: string): string {
  if (texto.length <= LIMITE_SAIDA) return texto
  return `${texto.slice(0, LIMITE_SAIDA)}\n[saída truncada em ${LIMITE_SAIDA} caracteres]`
}

/** Converte o uuid só quando válido: evita erro de cast no Postgres. */
function uuidOuNull(valor: string | null | undefined): string | null {
  return valor && UUID.test(valor) ? valor : null
}

/**
 * Executa uma ferramenta permitida, registra `test_runs` e devolve a saída
 * truncada. Status: OK (código 0), TIMEOUT (prazo estourado) ou ERROR.
 */
export async function executarFerramenta(input: {
  scanId: string
  tool: Ferramenta
  args: string[]
  timeoutMs: number
  hypothesisId?: string | null
}): Promise<ResultadoExecucao> {
  if (!PERMITIDAS.has(input.tool)) {
    throw new FerramentaNaoPermitidaError(input.tool)
  }

  for (const arg of input.args) {
    if (typeof arg !== "string" || arg.includes("\0")) {
      throw new Error("Argumento inválido para execução de ferramenta.")
    }
  }

  const comando = binario(input.tool)
  const inicio = new Date()

  const resultado = await executar(
    comando,
    input.args,
    Math.max(1_000, input.timeoutMs)
  )

  const fim = new Date()
  const durationMs = fim.getTime() - inicio.getTime()
  const status: StatusTeste = resultado.tempoEsgotado
    ? "TIMEOUT"
    : resultado.codigo === 0
      ? "OK"
      : "ERROR"

  const stdout = truncar(resultado.stdout)
  const stderr = truncar(resultado.stderr)

  const testRunId = await inserirTestRun({
    scanId: input.scanId,
    hypothesisId: uuidOuNull(input.hypothesisId),
    tool: input.tool,
    command: comando,
    args: input.args,
    status,
    exitCode: resultado.codigo,
    stdout,
    stderr,
    durationMs,
    startedAt: inicio,
    finishedAt: fim,
  })

  return {
    tool: input.tool,
    status,
    exitCode: resultado.codigo,
    stdout,
    stderr,
    durationMs,
    testRunId,
  }
}

const cacheDisponivel = new Map<string, boolean>()

async function caminhoExiste(caminho: string): Promise<boolean> {
  if (
    isAbsolute(caminho) ||
    caminho.includes("/") ||
    caminho.includes("\\")
  ) {
    try {
      await access(caminho)
      return true
    } catch {
      return false
    }
  }

  const localizador = process.platform === "win32" ? "where" : "which"
  const resultado = await executar(localizador, [caminho], 5_000)
  return resultado.codigo === 0 && resultado.stdout.trim().length > 0
}

/** Diz se o binário existe no container (com cache por processo). */
export async function ferramentaDisponivel(tool: Ferramenta): Promise<boolean> {
  const cacheado = cacheDisponivel.get(tool)
  if (cacheado !== undefined) return cacheado

  const existe = await caminhoExiste(binario(tool))
  cacheDisponivel.set(tool, existe)
  return existe
}

export type DiagnosticoFerramenta = {
  tool: Ferramenta
  binario: string
  disponivel: boolean
}

/** Diagnóstico de inicialização: lista o que falta na imagem. */
export async function verificarFerramentas(): Promise<DiagnosticoFerramenta[]> {
  return Promise.all(
    FERRAMENTAS_PERMITIDAS.map(async (tool) => ({
      tool,
      binario: binario(tool),
      disponivel: await ferramentaDisponivel(tool),
    }))
  )
}
