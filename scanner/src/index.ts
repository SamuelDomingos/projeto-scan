import { Worker } from "bullmq"

import { config, nomesProxies, redis } from "./config"
import { falharScansOrfaos, pool } from "./db"
import { executarScan } from "./pipeline"
import { verificarFerramentas } from "./runner"

const FILA_SCANS = "scans"

let worker: Worker<{ scanId: string; userId: string; target: string }> | undefined

/** Diagnóstico de imagem: falha de ferramenta vira aviso, nunca crash do worker. */
async function logarFerramentas(): Promise<void> {
  const diagnostico = await verificarFerramentas()
  const ausentes = diagnostico.filter((item) => !item.disponivel)
  const presentes = diagnostico.filter((item) => item.disponivel)

  console.log(
    `[scanner] ferramentas presentes: ${presentes.map((item) => item.tool).join(", ") || "nenhuma"}`
  )

  if (ausentes.length > 0) {
    console.warn(
      `[scanner] ferramentas ausentes: ${ausentes.map((item) => `${item.tool} (${item.binario})`).join(", ")}`
    )
  }
}

async function iniciar(): Promise<void> {
  // Scans que estavam RUNNING quando o worker caiu ficariam presos para
  // sempre; marca como FAILED antes de assumir a fila.
  const orfaos = await falharScansOrfaos().catch(() => 0)
  if (orfaos > 0) {
    console.log(`[scanner] ${orfaos} scan(s) órfão(s) marcados como FAILED`)
  }

  worker = new Worker<{ scanId: string; userId: string; target: string }>(
    FILA_SCANS,
    async (job) => {
      const { scanId, userId, target } = job.data
      console.log(`[scanner] iniciando scan ${scanId} (${target})`)
      await executarScan(scanId, userId)
      console.log(`[scanner] finalizado scan ${scanId}`)
    },
    {
      connection: redis,
      concurrency: config.maxConcurrent,
    }
  )

  worker.on("failed", (job, erro) => {
    console.error(`[scanner] job ${job?.id} falhou: ${erro.message}`)
  })

  worker.on("error", (erro) => {
    console.error(`[scanner] erro na fila: ${erro.message}`)
  })

  console.log(
    `[scanner] pronto. fila=${FILA_SCANS} concorrência=${config.maxConcurrent} modo=${config.scanMode} allowlist=${config.allowlist.length} alvo(s)`
  )

  const aliasesProxy = nomesProxies()
  console.log(
    aliasesProxy.length > 0
      ? `[scanner] proxies de saída configurados: ${aliasesProxy.length} (${aliasesProxy.join(", ")})`
      : "[scanner] proxies de saída configurados: 0 (somente egress direct)"
  )

  await logarFerramentas().catch((erro: unknown) => {
    console.warn(
      `[scanner] diagnóstico de ferramentas falhou: ${erro instanceof Error ? erro.message : String(erro)}`
    )
  })
}

void iniciar().catch((erro: unknown) => {
  console.error(
    `[scanner] falha ao iniciar: ${erro instanceof Error ? erro.message : String(erro)}`
  )
  process.exit(1)
})

async function encerrar(sinal: string): Promise<void> {
  console.log(`[scanner] recebido ${sinal}; encerrando…`)
  await worker?.close()
  await pool.end()
  process.exit(0)
}

process.on("SIGINT", () => void encerrar("SIGINT"))
process.on("SIGTERM", () => void encerrar("SIGTERM"))
