import { join } from "node:path"
import { readFile } from "node:fs/promises"

import { checarCancelamento } from "../../cancel"
import { emitirEvento } from "../../events"
import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto, Severidade } from "../contexto"
import { pularSemProxy } from "../util"
import { achadoInfra, hostsVivos } from "./comum"

const MAX_HOSTS_TLS = 3
const TIMEOUT_TLS = 240_000
const MAX_ACHADOS_POR_HOST = 12

type EntradaTestssl = { id?: string; severity?: string; finding?: string; cve?: string }

const PROTOCOLOS_FRACOS = new Set(["SSLv2", "SSLv3", "TLS1", "TLS1_1"])

const SEVERIDADE: Record<string, Severidade> = {
  CRITICAL: "CRITICAL",
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
}

/** Ids que o testssl emite como ruído informativo mesmo com severidade baixa. */
const IGNORAR = new Set(["scanTime", "engine_problem", "service", "clientsimulation"])

function interessa(entrada: EntradaTestssl): Severidade | null {
  const id = entrada.id ?? ""
  if (!id || IGNORAR.has(id) || id.startsWith("clientsimulation")) return null
  const severidade = SEVERIDADE[(entrada.severity ?? "").toUpperCase()]
  if (!severidade) return null
  // Protocolo fraco só conta quando está de fato oferecido.
  if (PROTOCOLOS_FRACOS.has(id) && !/offered/i.test(entrada.finding ?? "")) return null
  if (PROTOCOLOS_FRACOS.has(id) && /not offered/i.test(entrada.finding ?? "")) return null
  return severidade
}

/**
 * TLS/SSL com testssl: protocolos fracos, cifras, certificado e
 * vulnerabilidades conhecidas (detecção, sem exploração nem DoS).
 */
export async function auditarTls(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (await pularSemProxy(ctx, "testssl", "tls")) return

  if (!(await ferramentaDisponivel("testssl"))) {
    await registrarCoverage(scanId, "tls", "skipped", "Binário testssl ausente.")
    return
  }

  const hosts = hostsVivos(ctx, MAX_HOSTS_TLS)
  if (hosts.length === 0) {
    await registrarCoverage(scanId, "tls", "skipped", "Nenhum host vivo para testar.")
    return
  }

  let total = 0
  for (const host of hosts) {
    await checarCancelamento(scanId)
    const saida = join(ctx.diretorio, `testssl-${host.replace(/[^a-z0-9.-]/gi, "_")}.json`)
    const resultado = await executarFerramenta({
      scanId,
      tool: "testssl",
      args: [
        "--jsonfile", saida, "--overwrite",
        "--quiet", "--color", "0", "--warnings", "off",
        // Protocolos, cifras padrão, certificado e vulnerabilidades (detecção).
        "-p", "-s", "-S", "-U",
        `${host}:443`,
      ],
      timeoutMs: TIMEOUT_TLS,
    })

    let entradas: EntradaTestssl[] = []
    try {
      const bruto = JSON.parse(await readFile(saida, "utf8")) as unknown
      if (Array.isArray(bruto)) entradas = bruto as EntradaTestssl[]
    } catch {
      // Sem JSON: porta 443 fechada ou testssl abortou.
    }

    if (entradas.length === 0) {
      await emitirEvento(scanId, {
        type: "step.info",
        step: "tls",
        message: `testssl sem resultado em ${host}:443 (status ${resultado.status}).`,
        severity: "warn",
      })
      continue
    }

    const relevantes = entradas
      .map((entrada) => ({ entrada, severidade: interessa(entrada) }))
      .filter((item): item is { entrada: EntradaTestssl; severidade: Severidade } =>
        item.severidade !== null
      )
      .slice(0, MAX_ACHADOS_POR_HOST)

    for (const { entrada, severidade } of relevantes) {
      total += 1
      const id = entrada.id ?? "tls"
      await achadoInfra(
        ctx,
        {
          title: `TLS (${id}) em ${host}: ${(entrada.finding ?? "").slice(0, 90)}`,
          severity: severidade,
          tool: "testssl",
          cwe: "CWE-327",
          url: `https://${host}`,
          asset: host,
          description: `testssl classificou "${id}" como ${severidade}: ${entrada.finding ?? ""}${
            entrada.cve ? ` (${entrada.cve})` : ""
          }`,
          reproduction: montarReproducao([
            `Rode o testssl no host:\n   testssl -p -s -S -U ${host}:443`,
            `Confira a linha "${id}" na saída.`,
          ]),
          remediation:
            "Desative SSLv2/SSLv3/TLS 1.0/1.1 e cifras fracas, renove certificado expirado ou fora da cadeia e atualize a pilha TLS.",
          raw: { id, finding: entrada.finding, cve: entrada.cve ?? null, host },
        },
        JSON.stringify(entrada)
      )
    }
  }

  await registrarCoverage(
    scanId,
    "tls",
    total > 0 ? "tested" : "clean",
    `${hosts.length} host(s) auditados; ${total} problema(s) de TLS.`
  )
}
