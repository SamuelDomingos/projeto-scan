import { join } from "node:path"
import { readFile } from "node:fs/promises"

import { checarCancelamento } from "../../cancel"
import { emitirEvento } from "../../events"
import { registrarCoverage, registrarObservacao } from "../../graph"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto } from "../contexto"
import { pularSemProxy } from "../util"
import { hostsVivos } from "./comum"

const MAX_HOSTS_WAF = 3
const TIMEOUT_WAF = 90_000

type SaidaWafw00f = { url?: string; detected?: boolean; firewall?: string; manufacturer?: string }

/**
 * Detecta WAF/CDN com wafw00f (passivo: requisições HTTP comuns). O resultado
 * fica em `ctx.waf` e orienta o ritmo das etapas seguintes; não vira achado.
 */
export async function detectarWaf(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  ctx.waf = ctx.waf ?? new Map()

  if (await pularSemProxy(ctx, "wafw00f", "waf")) return

  if (!(await ferramentaDisponivel("wafw00f"))) {
    await registrarCoverage(scanId, "waf", "skipped", "Binário wafw00f ausente.")
    return
  }

  const hosts = hostsVivos(ctx, MAX_HOSTS_WAF)
  if (hosts.length === 0) {
    await registrarCoverage(scanId, "waf", "skipped", "Nenhum host vivo para testar.")
    return
  }

  let detectados = 0
  for (const host of hosts) {
    await checarCancelamento(scanId)
    const saida = join(ctx.diretorio, `wafw00f-${host.replace(/[^a-z0-9.-]/gi, "_")}.json`)
    const resultado = await executarFerramenta({
      scanId,
      tool: "wafw00f",
      args: ["-f", "json", "-o", saida, `https://${host}`],
      timeoutMs: TIMEOUT_WAF,
    })

    let itens: SaidaWafw00f[] = []
    try {
      const bruto = JSON.parse(await readFile(saida, "utf8")) as unknown
      if (Array.isArray(bruto)) itens = bruto as SaidaWafw00f[]
    } catch {
      // Sem arquivo: wafw00f falhou ou não detectou nada.
    }

    const achou = itens.find((item) => item.detected && item.firewall && item.firewall !== "None")
    if (achou?.firewall) {
      detectados += 1
      const rotulo = achou.manufacturer ? `${achou.firewall} (${achou.manufacturer})` : achou.firewall
      ctx.waf.set(host, rotulo)
      await registrarObservacao(scanId, null, "wafw00f", `WAF/CDN em ${host}: ${rotulo}`, {
        host,
        firewall: achou.firewall,
        fabricante: achou.manufacturer ?? null,
      })
    } else if (resultado.status === "TIMEOUT") {
      await emitirEvento(scanId, {
        type: "step.warn",
        step: "waf",
        message: `wafw00f estourou o prazo em ${host}.`,
        severity: "warn",
      })
    }
  }

  await registrarCoverage(
    scanId,
    "waf",
    detectados > 0 ? "tested" : "clean",
    detectados > 0
      ? `${detectados} host(s) atrás de WAF/CDN: ${[...ctx.waf.values()].join(", ")}.`
      : `${hosts.length} host(s) sem WAF identificado.`
  )
}
