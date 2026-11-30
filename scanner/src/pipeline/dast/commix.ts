import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import { gravarFinding, reproducaoIa } from "../../ai-steps"
import { checarCancelamento } from "../../cancel"
import { config } from "../../config"
import { emitirEvento } from "../../events"
import {
  atualizarHipotese,
  criarHipotese,
  registrarCoverage,
  registrarEvidence,
} from "../../graph"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import { assetDaUrl, trechoRelevante } from "./comum"
import type { AlvoDast, Contexto } from "../contexto"
import { comProxy, hostDoUrl, limitar, parametrosDoUrl } from "../util"

export const PARAMETROS_COMANDO = new Set([
  "cmd",
  "exec",
  "command",
  "run",
  "ip",
  "host",
  "ping",
])

export function temParametroDeComando(url: string): boolean {
  try {
    return [...new URL(url).searchParams.keys()].some((nome) =>
      PARAMETROS_COMANDO.has(nome.toLowerCase())
    )
  } catch {
    return false
  }
}

/** Parâmetro de comando no corpo de um form POST (`ip=...&cmd=...`). */
export function dataTemParametroDeComando(data: string | undefined): boolean {
  if (!data) return false
  return data
    .split("&")
    .map((par) => par.split("=")[0]?.toLowerCase() ?? "")
    .some((nome) => PARAMETROS_COMANDO.has(nome))
}

/** commix v4 confirma com "appears to be injectable"; a negativa é o oposto. */
const SINAL_VULNERAVEL = /appears? to be injectable|is vulnerable/i
const SINAL_NEGATIVO = /does not (?:seem|appear) to be injectable|not vulnerable/i

export async function dastCommix(
  ctx: Contexto,
  alvos: AlvoDast[]
): Promise<void> {
  const { scanId } = ctx

  const candidatos = alvos.filter(
    (alvo) => temParametroDeComando(alvo.url) || dataTemParametroDeComando(alvo.data)
  )
  if (candidatos.length === 0) {
    await registrarCoverage(
      scanId,
      "commix",
      "skipped",
      "Nenhum parâmetro cmd/exec/command/run para testar."
    )
    return
  }

  if (!(await ferramentaDisponivel("commix"))) {
    await registrarCoverage(scanId, "commix", "skipped", "Binário commix ausente.")
    return
  }

  const diretorio = join(ctx.diretorio, "commix")
  await mkdir(diretorio, { recursive: true })

  for (const alvo of limitar(candidatos, 2)) {
    const { url, data } = alvo
    await checarCancelamento(scanId)
    const assetId = await assetDaUrl(ctx, url)

    const hipoteseId = await criarHipotese(scanId, {
      technique: "commix",
      rationale: `Parâmetro de comando em "${url}"${data ? " (POST)" : ""} pode permitir injeção de comando do sistema.`,
      assetId,
      confidence: 50,
      status: "RUNNING",
    })

    const resultado = await executarFerramenta({
      scanId,
      tool: "commix",
      args: comProxy(
        "commix",
        [
          "--url",
          url,
          ...(data ? [`--data=${data}`] : []),
          "--batch",
          "--level=1",
          "--timeout=15",
          "--output-dir",
          diretorio,
        ],
        ctx
      ),
      // Confirma em ~1min mas segue testando as outras técnicas: o timeout
      // encerra a ferramenta e a saída parcial já traz o veredito.
      timeoutMs: Math.min(config.toolTimeoutMs, 120_000),
      hypothesisId: hipoteseId,
    })

    const saida = `${resultado.stdout}\n${resultado.stderr}`
    const vulneravel = SINAL_VULNERAVEL.test(saida) && !SINAL_NEGATIVO.test(saida)

    await atualizarHipotese(hipoteseId, vulneravel ? "CONFIRMED" : "REJECTED")
    await registrarCoverage(
      scanId,
      "commix",
      vulneravel ? "tested" : "clean",
      vulneravel
        ? `Injeção de comando confirmada em ${url}.`
        : `Nenhuma injeção de comando confirmada em ${url}.`,
      assetId
    )

    if (!vulneravel) continue

    const trecho = trechoRelevante(saida, /appears? to be injectable|is vulnerable/i)
    const findingId = await gravarFinding(ctx, {
      title: `Injeção de comando confirmada em ${url}`,
      severity: "CRITICAL",
      tool: "commix",
      cwe: "CWE-78",
      url,
      asset: hostDoUrl(url) ?? ctx.alvo,
      description:
        "O commix confirmou injeção de comando do sistema no parâmetro testado.",
      evidence: trecho,
      reproduction: await reproducaoIa(ctx, "commix", url, saida, [
        `Reproduza o teste de injeção de comando:\n   commix --url="${url}" --batch`,
        `Parâmetro(s) testado(s): ${parametrosDoUrl(url)}. O commix deve reportar o parâmetro injetável na saída.`,
        "Use apenas o comando inofensivo padrão do commix; não envie payload destrutivo.",
      ]),
      remediation:
        "Nunca monte comando de shell com entrada do usuário; use APIs de execução seguras e valide a entrada.",
      raw: { url, status: resultado.status, exitCode: resultado.exitCode },
    })

    if (!findingId) continue

    await registrarEvidence(scanId, "COMMAND", trecho, findingId, resultado.testRunId)
    ctx.stats.achados += 1

    await emitirEvento(scanId, {
      type: "step.completed",
      step: "dast",
      message: `Achado confirmado: injeção de comando em ${url}.`,
      severity: "error",
      metadata: { url, tool: "commix" },
    })
  }
}
