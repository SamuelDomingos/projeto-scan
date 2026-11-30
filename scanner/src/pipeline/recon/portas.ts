import { readFile } from "node:fs/promises"
import net from "node:net"
import { join } from "node:path"

import { normalizarHost } from "../../guard"
import type { FindingInput } from "../../db"

import { checarCancelamento } from "../../cancel"
import { config } from "../../config"
import { emitirEvento } from "../../events"
import {
  registrarCoverage,
  registrarEvidence,
  registrarObservacao,
  upsertAsset,
} from "../../graph"
import { gravarFinding } from "../../ai-steps"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import { montarReproducao } from "../../repro"
import { MAX_HOSTS, PORTAS_SENSIVEIS, type Contexto, type Porta, type Severidade } from "../contexto"
import {
  ehDominio,
  hostEmEscopo,
  limitar,
  salvarStats,
  tipoDoAlvo,
  arquivoDeEntrada,
  comProxy,
  limparAnsi,
  pularSemProxy,
  lerLinhas,
} from "../util"

export async function registrarPortasSensiveis(ctx: Contexto): Promise<void> {
  const vistos = new Set<string>()

  for (const porta of ctx.portas) {
    const regra = PORTAS_SENSIVEIS[porta.porta]
    if (!regra) continue

    const chave = `${porta.host}:${porta.porta}:${regra.motivo}`
    if (vistos.has(chave)) continue
    vistos.add(chave)

    const finding: FindingInput = {
      title: `${regra.motivo} (${porta.porta}/${porta.servico})`,
      severity: regra.severidade,
      tool: "nmap",
      asset: `${porta.host}:${porta.porta}`,
      description: `A porta ${porta.porta} (${porta.servico}${porta.produto ? ` — ${porta.produto}` : ""}) respondeu em ${porta.host}. Alvo do scan: ${ctx.alvo}.`,
      evidence: `${porta.host}:${porta.porta} — ${porta.servico}${porta.produto ? ` / ${porta.produto}` : ""}`,
      reproduction: montarReproducao([
        `Identifique o serviço exposto:\n   nmap -sV -p ${porta.porta} ${porta.host}`,
        `Valide a conectividade TCP:\n   nc -vz ${porta.host} ${porta.porta}`,
        `Serviço esperado: ${porta.servico}${porta.produto ? ` (${porta.produto})` : ""}. Confirme que ele só deveria aceitar conexões de rede interna.`,
      ]),
      remediation:
        "Restrinja o serviço a rede interna/VPN, aplique autenticação forte e mantenha a versão atualizada.",
      raw: porta,
    }

    const findingId = await gravarFinding(ctx, finding)
    if (!findingId) continue
    await registrarEvidence(
      ctx.scanId,
      "COMMAND",
      finding.evidence ?? `${porta.host}:${porta.porta}`,
      findingId
    )
    ctx.stats.achados += 1
  }
}

export async function lerNmap(caminho: string): Promise<Porta[]> {
  const xml = await readFile(caminho, "utf8").catch(() => "")
  const portas: Porta[] = []

  const blocosHost = xml.split(/<host\b/).slice(1)

  for (const bloco of blocosHost) {
    const hostMatch = /<address addr="([^"]+)"/.exec(bloco)
    const host = hostMatch?.[1]
    if (!host) continue

    const regexPorta =
      /<port protocol="tcp" portid="(\d+)"[^>]*>\s*<state state="open"[^>]*\/>\s*<service([^>]*)\/?>/g

    let match: RegExpExecArray | null
    while ((match = regexPorta.exec(bloco)) !== null) {
      const atributos = match[2] ?? ""
      portas.push({
        host,
        porta: Number(match[1]),
        servico: /name="([^"]*)"/.exec(atributos)?.[1] ?? "desconhecido",
        produto: /product="([^"]*)"/.exec(atributos)?.[1],
      })
    }
  }

  return portas
}

