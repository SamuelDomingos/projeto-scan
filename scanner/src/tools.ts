import { spawn } from "node:child_process"

export type ResultadoFerramenta = {
  codigo: number | null
  stdout: string
  stderr: string
  tempoEsgotado: boolean
}

/** Teto de memória por stream: o runner trunca de novo antes de gravar. */
const LIMITE_BUFFER = 2_000_000

function acumular(atual: string, parte: Buffer): string {
  if (atual.length >= LIMITE_BUFFER) return atual
  return (atual + parte.toString("utf8")).slice(0, LIMITE_BUFFER)
}

/**
 * Executa uma ferramenta com timeout e mata o grupo de processos inteiro
 * (as ferramentas do Kali costumam abrir filhos que sobrevivem ao SIGTERM).
 */
export function executar(
  comando: string,
  args: string[],
  timeoutMs: number
): Promise<ResultadoFerramenta> {
  return new Promise((resolve) => {
    const filho = spawn(comando, args, {
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    })

    let stdout = ""
    let stderr = ""
    let tempoEsgotado = false

    const limite = Math.max(1_000, timeoutMs)
    const timer = setTimeout(() => {
      tempoEsgotado = true
      encerrarArvore(filho.pid)
    }, limite)

    filho.stdout?.on("data", (parte: Buffer) => {
      stdout = acumular(stdout, parte)
    })
    filho.stderr?.on("data", (parte: Buffer) => {
      stderr = acumular(stderr, parte)
    })

    filho.on("error", (erro) => {
      clearTimeout(timer)
      resolve({
        codigo: null,
        stdout,
        stderr: `${stderr}\n${erro.message}`.trim(),
        tempoEsgotado,
      })
    })

    filho.on("close", (codigo) => {
      clearTimeout(timer)
      resolve({ codigo, stdout, stderr, tempoEsgotado })
    })
  })
}

function encerrarArvore(pid: number | undefined): void {
  if (!pid) return
  try {
    if (process.platform === "win32") {
      process.kill(pid, "SIGKILL")
    } else {
      process.kill(-pid, "SIGKILL")
    }
  } catch {
    // Processo já terminou.
  }
}

/** Caminho do binário: permite override por env (imagem Kali). */
export function binario(nome: string): string {
  return process.env[`${nome.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_BIN`] ?? nome
}
