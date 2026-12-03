import {
  cadeiasIa,
  etapaAgenteAutonomo,
  fechoCobertura,
  hipotesesIa,
  planejarAposRecon,
  reconciliarHipoteses,
} from "../ai-steps"
import { emitirEvento } from "../events"
import { registrarCoverage } from "../graph"
import { marcarEtapa } from "../db"
import { etapaLogin, iniciarSessaoSecundaria, renovarSessao } from "../login"
import { etapaOsint } from "../osint"
import { etapaAcesso } from "../checks-acesso"
import { etapaFormularios } from "../forms"
import { etapaMatriz } from "../tecnicas"
import { etapaChecks } from "../web-checks"
import { etapaCrawl, extrairEndpointsJs } from "./crawl"
import { etapaDast } from "./dast"
import { etapaDiscovery } from "./discovery"
import { etapaFingerprint } from "./fingerprint"
import { etapaInfra } from "./infra"
import { etapaAnaliseEstatica, etapaHistorico } from "./superficie"
import { etapaDescobertaProfunda, etapaScannersWeb } from "./web"
import { etapaNuclei } from "./nuclei"
import { etapaRecon } from "./recon"
import { etapaCorrelacao } from "./correlacao"
import { etapaPulada } from "./util"
import type { Contexto } from "./contexto"

/** Marca no Andamento as etapas que a retomada pulou (não ficam "pendente"). */
async function sinalizarPulo(
  ctx: Contexto,
  passos: string[],
  motivo: string
): Promise<void> {
  for (const passo of passos) {
    await emitirEvento(ctx.scanId, {
      type: "step.skipped",
      step: passo,
      message: motivo,
    })
  }
}

/**
 * Cadeia de etapas do scan depois do setup: recon → osint → fingerprint →
 * login → hipóteses → crawl/discovery/nuclei (conforme intensidade) →
 * formulários → checks → planejador → DAST → acesso → agente → matriz →
 * correlação → fecho de lacunas. Retomada e intensidade light pulam etapas
 * já cobertas (registrando cobertura com motivo).
 */
export async function executarEtapas(ctx: Contexto): Promise<void> {
  const { scanId, scan } = ctx

  // Ambos os tipos executam a cadeia completa; o que muda é o foco/escopo
  // de intensidade autorizada, nunca a ausência de reconhecimento.
  if (etapaPulada(scan, "recon")) {
    await registrarCoverage(scanId, "recon", "skipped", "retomada: recon já concluído")
    await sinalizarPulo(ctx, ["subfinder", "nmap"], "Pulado na retomada: recon já concluído no scan anterior.")
  } else {
    await etapaRecon(ctx)
    await marcarEtapa(scanId, "recon")
  }

  if (etapaPulada(scan, "osint")) {
    await registrarCoverage(scanId, "osint", "skipped", "retomada: OSINT já concluído")
  } else {
    await etapaOsint(ctx)
    await marcarEtapa(scanId, "osint")
  }

  if (etapaPulada(scan, "fingerprint")) {
    await registrarCoverage(scanId, "fingerprint", "skipped", "retomada: fingerprint já concluído")
    await sinalizarPulo(ctx, ["httpx"], "Pulado na retomada: fingerprint já concluído no scan anterior.")
  } else {
    await etapaFingerprint(ctx)
    await marcarEtapa(scanId, "fingerprint")
  }

  // WAF, TLS e DNS/e-mail: precisam dos hosts vivos do fingerprint.
  await etapaInfra(ctx)

  // Login sempre roda de novo: é barato e garante sessão para o resto.
  await etapaLogin(ctx)
  // Segunda conta (menor privilégio) para IDOR/autorização.
  await abrirSegundaSessao(ctx)
  // Hipóteses autorais a partir do que a tecnologia detectada sugere.
  await hipotesesIa(ctx)

  const intensidade = (ctx.scan.intensity || "").toLowerCase()

  if (intensidade === "light") {
    await registrarCoverage(
      scanId,
      "katana",
      "skipped",
      "intensidade light: crawl pulado (modo rápido)"
    )
    await registrarCoverage(
      scanId,
      "nuclei",
      "skipped",
      "intensidade light: nuclei pulado (modo rápido)"
    )
    await emitirEvento(scanId, {
      type: "step.info",
      step: "light",
      message: "Modo rápido: crawl, descoberta e nuclei pulados.",
    })
  } else {
    if (etapaPulada(scan, "crawl")) {
      await registrarCoverage(scanId, "katana", "skipped", "retomada: crawl já concluído")
      await renovarSessao(ctx)
    } else {
      // URLs históricas entram antes do crawl para alimentar discovery/nuclei.
      await etapaHistorico(ctx)
      await etapaCrawl(ctx)
      await extrairEndpointsJs(ctx)
      await etapaAnaliseEstatica(ctx)
      // O crawl pode ter seguido logout.php: garante sessão viva adiante.
      await renovarSessao(ctx)
      await marcarEtapa(scanId, "crawl")
    }

    if (intensidade === "standard" || intensidade === "aggressive") {
      if (etapaPulada(scan, "discovery")) {
        await registrarCoverage(scanId, "ffuf", "skipped", "retomada: descoberta já concluída")
      } else {
        await etapaDiscovery(ctx)
        await marcarEtapa(scanId, "discovery")
      }
    } else {
      await registrarCoverage(
        scanId,
        "ffuf",
        "skipped",
        `Intensidade "${ctx.scan.intensity}" não inclui descoberta de conteúdo.`
      )
      await emitirEvento(scanId, {
        type: "step.info",
        step: "ffuf",
        message: "Descoberta de conteúdo pulada nesta intensidade.",
      })
    }

    if (etapaPulada(scan, "nuclei")) {
      await registrarCoverage(scanId, "nuclei", "skipped", "retomada: nuclei já concluído")
      await sinalizarPulo(ctx, ["nuclei"], "Pulado na retomada: nuclei já concluído no scan anterior.")
    } else {
      await etapaNuclei(ctx)
      await marcarEtapa(scanId, "nuclei")
    }

    // Descoberta recursiva e parâmetros ocultos alimentam checks e DAST.
    if (intensidade === "standard" || intensidade === "aggressive") {
      await etapaDescobertaProfunda(ctx)
    }
  }

  // Formulários: GET vira URL com parâmetro; POST vira alvo com --data.
  // Sessão renovada já aqui: sem ela o form fetch cai no /login.
  await renovarSessao(ctx)
  await etapaFormularios(ctx)
  await etapaChecks(ctx)
  if (intensidade === "standard" || intensidade === "aggressive") {
    await etapaScannersWeb(ctx)
  }
  // Antes do DAST (nuclei pode ter demorado), sessão ainda vale?
  await renovarSessao(ctx)
  // Planejador IA lê grafo + cobertura e decide onde perseguir no DAST.
  await planejarAposRecon(ctx)
  await etapaDast(ctx)
  // CSRF, IDOR (2 contas), upload, XSS DOM/armazenado.
  await etapaAcesso(ctx)
  // Agente autônomo: a IA decide ações para cobrir as lacunas restantes.
  await etapaAgenteAutonomo(ctx)

  // Matriz: mede o que foi testado, limpo e pulado (com motivo).
  await etapaMatriz(ctx)

  await etapaCorrelacao(ctx)
  // Cadeias propostas pela IA, reconciliação de hipóteses e fecho de lacunas.
  await cadeiasIa(ctx)
  await reconciliarHipoteses(ctx)
  await fechoCobertura(ctx)
}

/** Abre a segunda sessão (menor privilégio) quando o scan trouxe a conta. */
async function abrirSegundaSessao(ctx: Contexto): Promise<void> {
  if (!ctx.scan.loginUser2 || !ctx.scan.loginPass2) {
    await registrarCoverage(
      ctx.scanId,
      "login2",
      "skipped",
      "sem segunda conta de teste (IDOR/autorização ficam limitados)"
    )
    return
  }

  const sessao = await iniciarSessaoSecundaria(ctx)
  if (!sessao) {
    await registrarCoverage(
      ctx.scanId,
      "login2",
      "clean",
      "segunda conta não autenticou (credencial inválida ou form não encontrado)"
    )
    await emitirEvento(ctx.scanId, {
      type: "step.warn",
      step: "login2",
      message: "Segunda conta não autenticou; comparação de autorização/IDOR indisponível.",
      severity: "warn",
    })
    return
  }

  ctx.cookie2 = sessao.cookie
  ctx.cookie2Host = sessao.host
  await registrarCoverage(
    ctx.scanId,
    "login2",
    "tested",
    `Sessão secundária aberta em ${sessao.host}; comparação de autorização habilitada.`
  )
  await emitirEvento(ctx.scanId, {
    type: "step.completed",
    step: "login2",
    message: `Segunda conta autenticada em ${sessao.host}; IDOR/autorização comparáveis.`,
  })
}
