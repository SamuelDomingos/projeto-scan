import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { registrarCoverage } from "../../graph"
import { requisitar } from "../../http"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto, Severidade } from "../contexto"
import { achadoInfra } from "../infra/comum"
import { urlEmEscopo } from "../util"

/** Lockfiles que o osv-scanner entende; package.json sozinho não tem versões fixas. */
const MANIFESTOS = /(?:^|\/)(package-lock\.json|yarn\.lock|composer\.lock|requirements\.txt|Gemfile\.lock|go\.sum|pnpm-lock\.yaml)(?:\?|$)/i
const MAX_MANIFESTOS = 5

type SaidaOsv = {
  results?: {
    packages?: {
      package?: { name?: string; version?: string; ecosystem?: string }
      vulnerabilities?: { id?: string; summary?: string }[]
      groups?: { max_severity?: string }[]
    }[]
  }[]
}

function severidadePorCvss(valor: string | undefined): Severidade {
  const nota = Number(valor)
  if (!Number.isFinite(nota)) return "MEDIUM"
  if (nota >= 9) return "CRITICAL"
  if (nota >= 7) return "HIGH"
  if (nota >= 4) return "MEDIUM"
  return "LOW"
}

/** Manifestos de dependência expostos (descobertos por crawl/ffuf) → osv-scanner. */
export async function etapaDependencias(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (ctx.egress !== "direct") {
    await registrarCoverage(scanId, "osv", "skipped", "egress não direct: download dos manifestos sem proxy.")
    return
  }
  const urls = [...ctx.urls].filter((u) => MANIFESTOS.test(u) && urlEmEscopo(u, ctx)).slice(0, MAX_MANIFESTOS)
  if (urls.length === 0) {
    await registrarCoverage(scanId, "osv", "skipped", "Nenhum lockfile exposto descoberto.")
    return
  }
  if (!(await ferramentaDisponivel("osv-scanner"))) {
    await registrarCoverage(scanId, "osv", "skipped", "Binário osv-scanner ausente.")
    return
  }

  const dir = join(ctx.diretorio, "manifestos")
  await mkdir(dir, { recursive: true })
  let total = 0

  for (const [indice, url] of urls.entries()) {
    const resposta = await requisitar(url, {
      timeoutMs: 10_000,
      maxBytes: 3_000_000,
      validarUrl: (d) => urlEmEscopo(d, ctx),
    })
    if (!resposta || resposta.status !== 200 || !resposta.body) continue

    const nomeOriginal = new URL(url).pathname.split("/").pop() ?? "lock"
    // O osv-scanner reconhece o tipo pelo nome: mantém o nome original em subpasta.
    const subdir = join(dir, String(indice))
    await mkdir(subdir, { recursive: true })
    const caminho = join(subdir, nomeOriginal)
    await writeFile(caminho, resposta.body, "utf8")

    const r = await executarFerramenta({
      scanId,
      tool: "osv-scanner",
      args: ["scan", "--format", "json", "--lockfile", caminho],
      timeoutMs: 120_000,
    })

    let dados: SaidaOsv = {}
    try {
      dados = JSON.parse(r.stdout) as SaidaOsv
    } catch {
      continue
    }

    const pacotes = (dados.results ?? []).flatMap((x) => x.packages ?? []).filter((p) => (p.vulnerabilities ?? []).length > 0)
    if (pacotes.length === 0) continue

    const piores = pacotes.map((p) => severidadePorCvss(p.groups?.[0]?.max_severity))
    const ordem: Severidade[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]
    const pior = piores.sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b))[0] ?? "MEDIUM"
    const lista = pacotes
      .slice(0, 10)
      .map((p) => `${p.package?.name}@${p.package?.version} (${(p.vulnerabilities ?? []).map((v) => v.id).slice(0, 3).join(", ")})`)

    total += pacotes.length
    await achadoInfra(
      ctx,
      {
        title: `Dependências vulneráveis em ${nomeOriginal} exposto (${pacotes.length} pacote(s))`,
        severity: pior,
        tool: "osv",
        cwe: "CWE-1104",
        url,
        asset: ctx.alvo,
        description: `O arquivo ${nomeOriginal} está acessível publicamente e lista ${pacotes.length} pacote(s) com vulnerabilidade conhecida: ${lista.join("; ")}.`,
        reproduction: montarReproducao([
          `Baixe o manifesto:\n   curl -s "${url}" -o ${nomeOriginal}`,
          `Rode: osv-scanner scan --lockfile ${nomeOriginal}`,
        ]),
        remediation: "Bloqueie o acesso público ao manifesto e atualize os pacotes vulneráveis.",
        raw: { url, pacotes: pacotes.length },
      },
      JSON.stringify(pacotes.slice(0, 30)).slice(0, 10_000)
    )
  }

  await registrarCoverage(scanId, "osv", total > 0 ? "tested" : "clean", `${urls.length} manifesto(s); ${total} pacote(s) vulnerável(is).`)
}
