import { mkdir, writeFile } from "node:fs/promises"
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
import { assetDaUrl } from "./comum"
import type { AlvoDast, Contexto } from "../contexto"
import { comProxy, hostDoUrl, lerLinhas, limparAnsi, limitar } from "../util"

// Conjunto enxuto: o dalfox padrão varre milhares de payloads/parâmetros e
// estoura o timeout sem entregar o POC. Estes cobrem HTML, atributo e script.
const PAYLOADS_XSS = [
  "<script>alert(1)</script>",
  "\"><img src=x onerror=alert(1)>",
  "<img src=x onerror=alert(1)>",
  "<svg/onload=alert(1)>",
  "'><svg/onload=alert(1)>",
  "\"><script>alert(1)</script>",
  "javascript:alert(1)",
  "<details open ontoggle=alert(1)>",
]

/** Parâmetros testáveis: query da URL + campos do corpo POST. */
function parametrosDoAlvo(url: string, data?: string): string[] {
  const nomes = new Set<string>()
  try {
    for (const nome of new URL(url).searchParams.keys()) nomes.add(nome)
  } catch {
    // URL inválida: segue só com o corpo.
  }
  if (data) {
    for (const par of data.split("&")) {
      const nome = par.split("=")[0]
      if (nome) nomes.add(nome)
    }
  }
  // Botão de submit não é fonte de entrada.
  return [...nomes].filter((nome) => nome && nome.toLowerCase() !== "submit").slice(0, 6)
}

/** dalfox v2 marca POC confirmado com [POC]; versões antigas usavam [VULN]. */
const MARCA_POC = /\[POC\]|\[VULN\]|\bXSS\b/i

export async function dastDalfox(ctx: Contexto, alvos: AlvoDast[]): Promise<void> {
  const { scanId } = ctx

  if (!(await ferramentaDisponivel("dalfox"))) {
    await registrarCoverage(scanId, "dalfox", "skipped", "Binário dalfox ausente.")
    return
  }

  const diretorio = join(ctx.diretorio, "dalfox")
  await mkdir(diretorio, { recursive: true })
  const arquivoPayloads = join(diretorio, "payloads.txt")
  await writeFile(arquivoPayloads, `${PAYLOADS_XSS.join("\n")}\n`, "utf8")

  for (const [indice, alvo] of limitar(alvos, 3).entries()) {
    const { url, data } = alvo
    await checarCancelamento(scanId)
    const assetId = await assetDaUrl(ctx, url)
    const arquivoSaida = join(diretorio, `saida-${indice}.txt`)

    const parametros = parametrosDoAlvo(url, data)
    if (parametros.length === 0) {
      await registrarCoverage(scanId, "dalfox", "skipped", `Sem parâmetro testável em ${url}.`, assetId)
      continue
    }

    const hipoteseId = await criarHipotese(scanId, {
      technique: "dalfox",
      rationale: `Parâmetro refletido em "${url}"${data ? " (POST)" : ""} pode permitir XSS; testar com um worker e atraso.`,
      assetId,
      confidence: 40,
      status: "RUNNING",
    })

    const resultado = await executarFerramenta({
      scanId,
      tool: "dalfox",
      args: comProxy(
        "dalfox",
        [
          "url",
          url,
          ...(data ? ["-d", data, "-X", "POST"] : []),
          "-p",
          parametros.join(","),
          // Sem descoberta/mineração: `-p` já diz onde injetar. Headless e
          // BAV não mudam a confirmação de reflexão e multiplicam requests.
          "--skip-discovery",
          "--skip-mining-all",
          "--skip-headless",
          "--skip-bav",
          "--custom-payload",
          arquivoPayloads,
          "--only-custom-payload",
          "--silence",
          "--no-spinner",
          "--worker",
          "2",
          "--delay",
          "100",
          "--timeout",
          "10",
          "--output",
          arquivoSaida,
        ],
        ctx
      ),
      timeoutMs: Math.min(config.toolTimeoutMs, 90_000),
      hypothesisId: hipoteseId,
    })

    const linhasArquivo = await lerLinhas(arquivoSaida)
    const linhas = linhasArquivo.length > 0 ? linhasArquivo : resultado.stdout.split(/\r?\n/)
    const achados = linhas
      .map((linha) => limparAnsi(linha).trim())
      .filter((linha) => MARCA_POC.test(linha))
      .slice(0, 3)

    const vulneravel = achados.length > 0
    await atualizarHipotese(hipoteseId, vulneravel ? "CONFIRMED" : "REJECTED")
    await registrarCoverage(
      scanId,
      "dalfox",
      vulneravel ? "tested" : "clean",
      vulneravel ? `XSS confirmado em ${url}.` : `Nenhum XSS confirmado em ${url}.`,
      assetId
    )

    if (!vulneravel) continue

    const trecho = achados.join("\n").slice(0, 4_000)
    const findingId = await gravarFinding(ctx, {
      title: `XSS confirmado em ${url}${data ? " (POST)" : ""}`,
      severity: "HIGH",
      tool: "dalfox",
      cwe: "CWE-79",
      url,
      asset: hostDoUrl(url) ?? ctx.alvo,
      description:
        "O dalfox confirmou execução de payload XSS refletido no parâmetro testado.",
      evidence: trecho,
      reproduction: await reproducaoIa(ctx, "dalfox", url, trecho, [
        `Reproduza o teste de XSS:\n   dalfox url "${url}"`,
        `Payload/reflexão citada na evidência:\n   ${trecho.slice(0, 600)}`,
        `Confirme no navegador que o payload executa no contexto de ${hostDoUrl(url) ?? ctx.alvo}; não use payload destrutivo.`,
      ]),
      remediation:
        "Codifique a saída no contexto correto, valide a entrada e adote Content-Security-Policy restritiva.",
      raw: { url, data: data ?? null, achados },
    })

    if (!findingId) continue

    await registrarEvidence(scanId, "COMMAND", trecho, findingId, resultado.testRunId)
    ctx.stats.achados += 1

    await emitirEvento(scanId, {
      type: "step.completed",
      step: "dast",
      message: `Achado confirmado: XSS em ${url}.`,
      severity: "error",
      metadata: { url, tool: "dalfox" },
    })
  }
}
