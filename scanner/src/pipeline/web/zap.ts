import { join } from "node:path"
import { readFile } from "node:fs/promises"

import { checarCancelamento } from "../../cancel"
import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto, Severidade } from "../contexto"
import { achadoInfra } from "../infra/comum"
import { pularSemProxy } from "../util"

const MAX_ALERTAS = 25
const RISCO: Record<string, Severidade> = { "3": "HIGH", "2": "MEDIUM", "1": "LOW" }

type Alerta = {
  name?: string
  riskcode?: string
  desc?: string
  solution?: string
  cweid?: string
  instances?: { uri?: string; method?: string; param?: string; evidence?: string }[]
}
type Relatorio = { site?: { "@name"?: string; alerts?: Alerta[] }[] }

const limpar = (html: string | undefined) => (html ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()

/**
 * OWASP ZAP em modo quick scan (spider + varredura ativa). Por incluir
 * varredura ativa, só roda com intensity=aggressive + authorizationExploit.
 */
export async function etapaZap(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  const ativo =
    (ctx.scan.intensity || "").toLowerCase() === "aggressive" &&
    ctx.scan.authorizationExploit &&
    ctx.scan.authorizationConfirmed

  if (!ativo) {
    await registrarCoverage(scanId, "zap", "skipped", "exige intensity=aggressive + authorizationExploit (varredura ativa do ZAP).")
    return
  }
  if (await pularSemProxy(ctx, "zaproxy", "zap")) return
  if (!(await ferramentaDisponivel("zaproxy"))) {
    await registrarCoverage(scanId, "zap", "skipped", "Binário zaproxy ausente.")
    return
  }

  const host = [...ctx.vivos][0] ?? ctx.alvo
  const alvo = `https://${host}`
  await checarCancelamento(scanId)
  const saida = join(ctx.diretorio, "zap.json")

  await executarFerramenta({
    scanId,
    tool: "zaproxy",
    args: [
      "-cmd", "-silent", "-quickurl", alvo, "-quickout", saida,
      // Ritmo baixo: poucas threads e atraso entre requisições.
      "-config", "scanner.threadPerHost=2",
      "-config", "scanner.delayInMs=150",
      "-config", "connection.timeoutInSecs=15",
      "-config", "spider.maxDuration=3",
      "-config", "scanner.maxScanDurationInMins=8",
    ],
    timeoutMs: 600_000,
  })

  let relatorio: Relatorio = {}
  try {
    relatorio = JSON.parse(await readFile(saida, "utf8")) as Relatorio
  } catch {
    await registrarCoverage(scanId, "zap", "clean", "ZAP sem relatório (timeout ou alvo inacessível).")
    return
  }

  const alertas = (relatorio.site ?? []).flatMap((s) => s.alerts ?? []).filter((a) => RISCO[a.riskcode ?? ""])
  let total = 0
  for (const alerta of alertas.slice(0, MAX_ALERTAS)) {
    const severidade = RISCO[alerta.riskcode ?? ""]
    if (!severidade) continue
    const inst = alerta.instances?.[0]
    const url = inst?.uri ?? alvo
    total += 1
    await achadoInfra(
      ctx,
      {
        title: `ZAP: ${alerta.name ?? "alerta"} em ${url}`.slice(0, 200),
        severity: severidade,
        tool: "zap",
        cwe: alerta.cweid && alerta.cweid !== "-1" && alerta.cweid !== "0" ? `CWE-${alerta.cweid}` : null,
        url,
        asset: host,
        description: `${limpar(alerta.desc).slice(0, 700)}${inst?.param ? ` Parâmetro: ${inst.param}.` : ""} (${alerta.instances?.length ?? 1} ocorrência(s)).`,
        reproduction: montarReproducao([
          `Repita a requisição:\n   curl -si -X ${inst?.method ?? "GET"} "${url}"`,
          inst?.evidence ? `Procure na resposta: ${inst.evidence.slice(0, 80)}` : "Valide o alerta manualmente; o ZAP pode gerar falso positivo.",
        ]),
        remediation: limpar(alerta.solution).slice(0, 600) || "Siga a orientação do alerta do ZAP.",
        raw: { alerta: alerta.name, risco: alerta.riskcode, ocorrencias: alerta.instances?.length ?? 0 },
      },
      JSON.stringify(alerta).slice(0, 8_000)
    )
  }

  await registrarCoverage(scanId, "zap", total > 0 ? "tested" : "clean", `${alertas.length} alerta(s) relevante(s); ${total} reportado(s).`)
}
