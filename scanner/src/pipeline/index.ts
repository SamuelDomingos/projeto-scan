import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { anunciarIa } from "../ai-steps"
import { CanceladoError } from "../cancel"
import { config, resolverProxy } from "../config"
import {
  atualizarStats,
  carregarScan,
  contarSeveridades,
  finalizarScan,
  iniciarScan,
} from "../db"
import { emitirEvento } from "../events"
import { normalizarHost, validarEscopo } from "../guard"
import { etapaLogin } from "../login"
import { carregarMemoriaAlvo } from "../ai/memoria"
import { calcularScore } from "./correlacao"
import { executarEtapas } from "./etapas"
import { reidratarContexto } from "./util"
import { MAX_ALVOS_DAST, type Contexto } from "./contexto"

export type { Contexto } from "./contexto"

export async function executarScan(scanId: string, userId: string): Promise<void> {
  const scan = await carregarScan(scanId, userId)
  if (!scan) return

  if (!(await iniciarScan(scanId))) {
    // Já cancelado ou em execução por outro worker.
    return
  }

  const alvo = normalizarHost(scan.target)
  const scanType = (scan.scanType || "both").trim().toLowerCase()
  const egress = (scan.egress || "direct").trim().toLowerCase()
  const proxyUrl = resolverProxy(egress)
  let diretorio: string | null = null

  try {
    await emitirEvento(scanId, {
      type: "scan.started",
      step: null,
      message: `Scan iniciado para ${alvo} (tipo ${scanType}, egress ${egress}, intensidade ${scan.intensity}, modo ${config.scanMode}).`,
      metadata: { scanType, egress, intensity: scan.intensity },
    })

    if (egress !== "direct" && !proxyUrl) {
      const motivo = `Rede de saída não configurada: alias "${egress}" ausente em SCAN_PROXIES.`
      await emitirEvento(scanId, {
        type: "scan.failed",
        step: null,
        message: motivo,
        severity: "error",
        metadata: { egress, proxies: Object.keys(config.proxies) },
      })
      await finalizarScan(scanId, "FAILED", null, motivo)
      return
    }

    const escopo = await validarEscopo(alvo)

    if (!escopo.permitido) {
      await emitirEvento(scanId, {
        type: "scan.scope_rejected",
        step: null,
        message: escopo.motivo,
        severity: "error",
      })
      await finalizarScan(scanId, "FAILED", null, escopo.motivo)
      return
    }

    await emitirEvento(scanId, {
      type: "scan.scope_ok",
      step: null,
      message: `Escopo validado: ${escopo.enderecos.join(", ")}.`,
    })

    diretorio = await mkdtemp(join(tmpdir(), "project-scan-"))

    const ctx: Contexto = {
      scan,
      scanId,
      alvo,
      diretorio,
      scanType,
      egress,
      proxyUrl,
      stats: {
        subdominios: 0,
        hostsVivos: 0,
        portasAbertas: 0,
        tecnologias: 0,
        urls: 0,
        endpoints: 0,
        parametros: 0,
        achados: 0,
      },
      hosts: new Set([alvo]),
      vivos: new Set(),
      urls: new Set(),
      urlsComParametros: new Set(),
      portas: [],
      tecnologias: new Set(),
      cookie: null,
      cookieHost: null,
      urlDast: [],
      hostsIgnorados: new Set(),
      maxAlvosDast: MAX_ALVOS_DAST,
      sinaisHipotese: [],
      triagens: 0,
      formulariosPost: [],
      forcarLoginDeterministico: false,
      cookie2: null,
      cookie2Host: null,
      formulariosUpload: [],
      memoriaAlvo: null,
      supabaseAlvos: [],
      supabaseTabelas: [],
      fingerprints: new Set(),
      arquivosPagos: [],
      endpointsPagamento: [],
    }

    // Memória do alvo: o que scans anteriores já viram (episódica + semântica).
    ctx.memoriaAlvo = await carregarMemoriaAlvo(ctx)
    ctx.relogin = async () => {
      ctx.cookie = null
      ctx.cookieHost = null
      ctx.forcarLoginDeterministico = true
      await etapaLogin(ctx)
      ctx.forcarLoginDeterministico = false
    }
    if (ctx.memoriaAlvo) {
      await emitirEvento(scanId, {
        type: "step.info",
        step: "memoria",
        message: `Memória do alvo: ${ctx.memoriaAlvo.scansAnteriores} scan(s) anterior(es), ${ctx.memoriaAlvo.achados.length} achado(s) já registrados, ${ctx.memoriaAlvo.tecnicasLimpas.length} técnica(s) já testada(s) sem achado.`,
        metadata: { memoria: ctx.memoriaAlvo },
      })
    }

    await anunciarIa(ctx)

    // Retomada ("de onde parou"): reidrata a superfície já descoberta.
    if (scan.resumeFrom) {
      const origem = scan.resumeOf ?? scanId
      const ativos = await reidratarContexto(ctx, origem)

      if (ctx.urls.size === 0) {
        // Retomada sem nada reaproveitável cairia num scan vazio: roda do zero.
        scan.resumeFrom = null
        scan.resumeOf = null
        await emitirEvento(scanId, {
          type: "scan.resumed",
          step: null,
          message:
            "Retomada sem superfície reaproveitável: rodando do começo para não gerar resultado vazio.",
          metadata: { ativos },
        })
      } else {
        await emitirEvento(scanId, {
          type: "scan.resumed",
          step: null,
          message: `Retomando após "${scan.resumeFrom}": ${ativos} ativo(s) reaproveitado(s).`,
          metadata: { resumeFrom: scan.resumeFrom, ativos },
        })
      }
    }

    await executarEtapas(ctx)

    const severidades = await contarSeveridades(scanId)
    const score = calcularScore(severidades)
    await atualizarStats(scanId, { ...ctx.stats, severidades, stepAtual: 7 })
    await emitirEvento(scanId, {
      type: "scan.completed",
      step: null,
      message: `Scan concluído. ${ctx.stats.achados} achados, score ${score}.`,
      metadata: { ...ctx.stats, severidades },
    })
    await finalizarScan(scanId, "COMPLETED", score, null)
  } catch (erro) {
    if (erro instanceof CanceladoError) {
      await emitirEvento(scanId, {
        type: "scan.cancelled",
        step: null,
        message: "Execução interrompida: scan cancelado pela conta.",
        severity: "warn",
      }).catch(() => undefined)
      return
    }

    const motivo = erro instanceof Error ? erro.message : String(erro)
    await emitirEvento(scanId, {
      type: "scan.failed",
      step: null,
      message: `Falha na execução: ${motivo}`,
      severity: "error",
    }).catch(() => undefined)
    await finalizarScan(scanId, "FAILED", null, motivo)
  } finally {
    if (diretorio) await rm(diretorio, { recursive: true, force: true })
  }
}
