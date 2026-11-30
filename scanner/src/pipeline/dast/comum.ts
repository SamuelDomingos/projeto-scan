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

export function confirmouSqlmap(saida: string): boolean {
  if (/does not seem to be injectable|not injectable/i.test(saida)) return false
  if (/sqlmap identified the following injection point/i.test(saida)) return true
  if (/is vulnerable/i.test(saida)) return true
  if (/appears to be injectable/i.test(saida)) return true
  return /Parameter: .+\((GET|POST|COOKIE)\)[\s\S]{0,300}Type: /i.test(saida)
}

export function trechoRelevante(texto: string, padrao: RegExp): string {
  const linhas = texto.split(/\r?\n/)
  const indice = linhas.findIndex((linha) => padrao.test(linha))
  if (indice < 0) return texto.slice(0, 4_000)
  return linhas
    .slice(Math.max(0, indice - 3), indice + 8)
    .join("\n")
    .slice(0, 4_000)
}

export async function assetDaUrl(ctx: Contexto, url: string): Promise<string | null> {
  const host = hostDoUrl(url)
  if (!host) return null
  const hostId = await upsertAsset(ctx.scanId, tipoDoAlvo(host), host, null, {
    fonte: "dast",
  })
  return upsertAsset(ctx.scanId, "URL", url, hostId, { fonte: "dast" })
}

