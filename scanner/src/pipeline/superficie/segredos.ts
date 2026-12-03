import { checarCancelamento } from "../../cancel"
import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto, Severidade } from "../contexto"
import { achadoInfra } from "../infra/comum"
import { baixarBundles, mascarar, urlDoArquivo } from "./bundles"

type Candidato = { detector: string; arquivo: string; linha: number | null; mascara: string; verificado: boolean }

const DETECTORES_ALTOS = /aws|privatekey|private.key|stripe|github|gitlab|slack|twilio|sendgrid|mailgun|azure|gcp|firebase|openai|anthropic|supabase.?service/i

function severidadeDe(c: Candidato): Severidade {
  if (c.verificado) return "CRITICAL"
  return DETECTORES_ALTOS.test(c.detector) ? "HIGH" : "MEDIUM"
}

function linhasJson(texto: string): unknown[] {
  const itens: unknown[] = []
  for (const linha of texto.split(/\r?\n/)) {
    const limpa = linha.trim()
    if (!limpa.startsWith("{")) continue
    try {
      itens.push(JSON.parse(limpa))
    } catch {
      // Linha de log misturada: ignora.
    }
  }
  return itens
}

async function trufflehog(ctx: Contexto, dir: string): Promise<Candidato[]> {
  if (!(await ferramentaDisponivel("trufflehog"))) {
    await registrarCoverage(ctx.scanId, "trufflehog", "skipped", "Binário trufflehog ausente.")
    return []
  }
  // --no-verification: não usamos a credencial achada contra o provedor.
  const r = await executarFerramenta({
    scanId: ctx.scanId,
    tool: "trufflehog",
    args: ["filesystem", dir, "--json", "--no-update", "--no-verification"],
    timeoutMs: 180_000,
  })
  const candidatos: Candidato[] = []
  for (const item of linhasJson(r.stdout)) {
    const registro = item as {
      DetectorName?: string
      Verified?: boolean
      Raw?: string
      Redacted?: string
      SourceMetadata?: { Data?: { Filesystem?: { file?: string; line?: number } } }
    }
    const fs = registro.SourceMetadata?.Data?.Filesystem
    if (!registro.DetectorName || !fs?.file) continue
    candidatos.push({
      detector: registro.DetectorName,
      arquivo: fs.file,
      linha: fs.line ?? null,
      mascara: registro.Redacted || mascarar(registro.Raw ?? ""),
      verificado: false,
    })
  }
  await registrarCoverage(
    ctx.scanId,
    "trufflehog",
    candidatos.length > 0 ? "tested" : "clean",
    `${candidatos.length} candidato(s) de segredo (sem verificação ativa).`
  )
  return candidatos
}

async function gitleaks(ctx: Contexto, dir: string): Promise<Candidato[]> {
  if (!(await ferramentaDisponivel("gitleaks"))) {
    await registrarCoverage(ctx.scanId, "gitleaks", "skipped", "Binário gitleaks ausente.")
    return []
  }
  const r = await executarFerramenta({
    scanId: ctx.scanId,
    tool: "gitleaks",
    args: ["detect", "--no-git", "--source", dir, "--report-format", "json", "--report-path", "/dev/stdout", "--exit-code", "0", "--no-banner", "--redact"],
    timeoutMs: 120_000,
  })
  const candidatos: Candidato[] = []
  try {
    const inicio = r.stdout.indexOf("[")
    const lista = JSON.parse(inicio >= 0 ? r.stdout.slice(inicio) : "[]") as {
      RuleID?: string
      File?: string
      StartLine?: number
      Secret?: string
    }[]
    for (const item of lista) {
      if (!item.RuleID || !item.File) continue
      candidatos.push({
        detector: item.RuleID,
        arquivo: item.File,
        linha: item.StartLine ?? null,
        mascara: mascarar(item.Secret ?? "REDACTED"),
        verificado: false,
      })
    }
  } catch {
    // Saída não é JSON puro: sem candidatos.
  }
  await registrarCoverage(
    ctx.scanId,
    "gitleaks",
    candidatos.length > 0 ? "tested" : "clean",
    `${candidatos.length} candidato(s) de segredo.`
  )
  return candidatos
}

/** Segredos nos bundles com trufflehog e gitleaks (valor sempre mascarado). */
export async function etapaSegredos(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  const bundles = await baixarBundles(ctx)
  if (!bundles) {
    for (const t of ["trufflehog", "gitleaks"]) {
      await registrarCoverage(scanId, t, "skipped", "Nenhum bundle JS em escopo (ou egress indireto).")
    }
    return
  }

  await checarCancelamento(scanId)
  const todos = [...(await trufflehog(ctx, bundles.dir)), ...(await gitleaks(ctx, bundles.dir))]

  const vistos = new Set<string>()
  let reportados = 0
  for (const c of todos) {
    const url = urlDoArquivo(bundles, c.arquivo)
    const chave = `${url}|${c.mascara}`
    if (vistos.has(chave) || reportados >= 20) continue
    vistos.add(chave)
    reportados += 1

    await achadoInfra(
      ctx,
      {
        title: `Possível segredo (${c.detector}) exposto em ${url}`,
        severity: severidadeDe(c),
        tool: "segredos",
        cwe: "CWE-798",
        url,
        asset: ctx.alvo,
        description: `O detector ${c.detector} encontrou um valor com formato de credencial${c.linha ? ` na linha ${c.linha}` : ""}. Valor mascarado: ${c.mascara}. Não verificado contra o provedor.`,
        reproduction: montarReproducao([
          `Baixe o script:\n   curl -s "${url}" | grep -n "${c.mascara.slice(0, 4)}"`,
          "Confirme que o valor é uma credencial real e revogue-a se for.",
        ]),
        remediation: "Revogue e rotacione a credencial, remova-a do bundle e mova segredos para o servidor.",
        raw: { detector: c.detector, arquivo: url, linha: c.linha },
      },
      JSON.stringify({ detector: c.detector, arquivo: url, linha: c.linha, valor: c.mascara })
    )
  }
}
