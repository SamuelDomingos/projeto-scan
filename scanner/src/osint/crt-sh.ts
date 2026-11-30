import net from "node:net"

import { config } from "../config"
import { emitirEvento } from "../events"
import {
  registrarCoverage,
  registrarObservacao,
  upsertAsset,
} from "../graph"
import { normalizarHost } from "../guard"
import { requisitar } from "../http"
import type { Contexto } from "../pipeline"
import { TIME_OSINT } from "./comum"

const MAX_SUBDOMINIOS_CRT = 30

export async function consultarCrtSh(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!config.crtSh) {
    await registrarCoverage(scanId, "crt.sh", "skipped", "CRT_SH=false")
    return
  }

  if (net.isIP(ctx.alvo)) {
    await registrarCoverage(scanId, "crt.sh", "skipped", "Alvo é IP: sem certificados por nome")
    return
  }

  const url = `https://crt.sh/?q=%25.${encodeURIComponent(ctx.alvo)}&output=json`
  const resposta = await requisitar(url, {
    timeoutMs: TIME_OSINT,
    maxBytes: 2_000_000,
  })

  if (!resposta || resposta.status !== 200) {
    await registrarCoverage(
      scanId,
      "crt.sh",
      "skipped",
      `crt.sh indisponível${resposta ? ` (status ${resposta.status})` : ""}`
    )
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "osint",
      message: "crt.sh não respondeu; seguindo sem certificados.",
      severity: "warn",
    })
    return
  }

  let registros: Array<{ name_value?: string }> = []

  try {
    const dado = JSON.parse(resposta.body) as unknown
    if (Array.isArray(dado)) registros = dado as Array<{ name_value?: string }>
  } catch {
    await registrarCoverage(scanId, "crt.sh", "skipped", "Resposta do crt.sh não é JSON válido")
    return
  }

  const novos = new Set<string>()

  for (const registro of registros) {
    for (const bruto of (registro.name_value ?? "").split(/\r?\n/)) {
      const host = normalizarHost(bruto.replace(/^\*\./, ""))
      if (!host || host === ctx.alvo) continue
      if (!host.endsWith(`.${ctx.alvo}`)) continue
      if (ctx.hosts.has(host)) continue

      novos.add(host)
      if (novos.size >= MAX_SUBDOMINIOS_CRT) break
    }
    if (novos.size >= MAX_SUBDOMINIOS_CRT) break
  }

  for (const host of novos) {
    ctx.hosts.add(host)
    await upsertAsset(scanId, "SUBDOMAIN", host, null, { fonte: "crt.sh" })
  }

  ctx.stats.subdominios = Math.max(0, ctx.hosts.size - 1)

  await registrarObservacao(
    scanId,
    null,
    "crt.sh",
    `${novos.size} subdomínio(s) novos via Certificate Transparency.`,
    { amostra: [...novos].slice(0, 50) }
  )
  await registrarCoverage(
    scanId,
    "crt.sh",
    "tested",
    `${novos.size} subdomínio(s) adicionados ao grafo.`
  )
}
