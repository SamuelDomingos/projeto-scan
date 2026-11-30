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
  upsertAsset,
} from "../../graph"
import { urlEmEscopo } from "../../guard"
import { requisitar } from "../../http"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import { assetDaUrl, confirmouSqlmap, trechoRelevante } from "./comum"
import { MAX_ALVOS_DAST, MAX_ALVOS_POST, type Contexto, type AlvoDast } from "../contexto"
import {
  cookieDoAlvo,
  comProxy,
  hostDoUrl,
  comandoExecutado,
  lerLinhas,
  limparAnsi,
  salvarStats,
  tipoDoAlvo,
  limitar,
  parametrosDoUrl,
  temParametros,
} from "../util"

export async function dastSqlmap(ctx: Contexto, alvos: AlvoDast[]): Promise<void> {
  const { scanId } = ctx

  if (!(await ferramentaDisponivel("sqlmap"))) {
    await registrarCoverage(scanId, "sqlmap", "skipped", "Binário sqlmap ausente.")
    return
  }

  const diretorio = join(ctx.diretorio, "sqlmap")
  await mkdir(diretorio, { recursive: true })

  for (const alvo of limitar(alvos, 5)) {
    const { url, data } = alvo
    await checarCancelamento(scanId)
    const assetId = await assetDaUrl(ctx, url)

    const hipoteseId = await criarHipotese(scanId, {
      technique: "sqlmap",
      rationale: `Alvo ("${url}"${data ? ", form POST" : ""}) pode aceitar injeção SQL; testar com risk/level mínimos.`,
      assetId,
      confidence: 45,
      status: "RUNNING",
    })

    const argsSqlmap = comProxy(
      "sqlmap",
      [
        "-u",
        url,
        ...(data ? ["--data", data] : []),
        "--batch",
        "--risk=1",
        "--level=1",
        "--timeout=10",
        "--retries=1",
        "--technique=BEUSTQ",
        "--output-dir",
        diretorio,
      ],
      ctx
    )

    const resultado = await executarFerramenta({
      scanId,
      tool: "sqlmap",
      args: argsSqlmap,
      timeoutMs: Math.min(config.toolTimeoutMs, 90_000),
      hypothesisId: hipoteseId,
    })

    const saida = `${resultado.stdout}\n${resultado.stderr}`
    const vulneravel = confirmouSqlmap(saida)

    await atualizarHipotese(hipoteseId, vulneravel ? "CONFIRMED" : "REJECTED")
    await registrarCoverage(
      scanId,
      "sqlmap",
      vulneravel ? "tested" : "clean",
      vulneravel
        ? `Parâmetro injetável confirmado em ${url}.`
        : `Nenhuma injeção SQL confirmada em ${url}.`,
      assetId
    )

    if (!vulneravel) continue

    const trecho = trechoRelevante(saida, /is vulnerable|injectable/i)
    const parametros = data ? data.split("&").map((p) => p.split("=")[0]).join(", ") : parametrosDoUrl(url)
    const findingId = await gravarFinding(ctx, {
      title: `Injeção SQL confirmada em ${url}${data ? " (POST)" : ""}`,
      severity: "CRITICAL",
      tool: "sqlmap",
      cwe: "CWE-89",
      url,
      asset: hostDoUrl(url) ?? ctx.alvo,
      description: `O sqlmap confirmou parâmetro injetável por SQL${data ? " no corpo de um formulário POST" : ""}. Teste executado com risk=1 e level=1 para reduzir impacto.`,
      evidence: trecho,
      reproduction: await reproducaoIa(ctx, "sqlmap", url, saida, [
        `Comando executado pelo motor:\n   ${comandoExecutado("sqlmap", argsSqlmap)}`,
        `Parâmetro(s) injetável(is): ${parametros}. Confirme no trecho da evidência qual técnica o sqlmap reportou.`,
        `Reprodução mínima:\n   sqlmap -u "${url}"${data ? ` --data "${data}"` : ""} --batch --level=1 --risk=1`,
      ]),
      remediation:
        "Use consultas parametrizadas, valide a entrada e aplique o menor privilégio no usuário do banco.",
      raw: { url, data: data ?? null, status: resultado.status, exitCode: resultado.exitCode },
    })

    if (!findingId) continue

    await registrarEvidence(scanId, "COMMAND", trecho, findingId, resultado.testRunId)
    ctx.stats.achados += 1

    await emitirEvento(scanId, {
      type: "step.completed",
      step: "dast",
      message: `Achado confirmado: injeção SQL em ${url}.`,
      severity: "error",
      metadata: { url, tool: "sqlmap" },
    })
  }
}

