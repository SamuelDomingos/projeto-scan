import { join } from "node:path"
import { readFile } from "node:fs/promises"

import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto, Severidade } from "../contexto"
import { achadoInfra } from "../infra/comum"
import { baixarBundles, urlDoArquivo } from "./bundles"

type Vulnerabilidade = {
  severity?: string
  identifiers?: { CVE?: string[]; summary?: string }
  info?: string[]
}
type SaidaRetire = {
  data?: { file?: string; results?: { component?: string; version?: string; vulnerabilities?: Vulnerabilidade[] }[] }[]
}

const ORDEM: Severidade[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"]

function severidade(valor: string | undefined): Severidade {
  const v = (valor ?? "").toUpperCase()
  return (ORDEM as string[]).includes(v) ? (v as Severidade) : "MEDIUM"
}

/** Bibliotecas JS com vulnerabilidade conhecida (retire.js sobre os bundles). */
export async function etapaRetire(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!(await ferramentaDisponivel("retire"))) {
    await registrarCoverage(scanId, "retire", "skipped", "Binário retire ausente.")
    return
  }
  const bundles = await baixarBundles(ctx)
  if (!bundles) {
    await registrarCoverage(scanId, "retire", "skipped", "Nenhum bundle JS em escopo (ou egress indireto).")
    return
  }

  const saida = join(ctx.diretorio, "retire.json")
  await executarFerramenta({
    scanId,
    tool: "retire",
    args: ["--jspath", bundles.dir, "--outputformat", "json", "--outputpath", saida, "--exitwith", "0"],
    timeoutMs: 180_000,
  })

  let dados: SaidaRetire = {}
  try {
    dados = JSON.parse(await readFile(saida, "utf8")) as SaidaRetire
  } catch {
    // Sem saída: nada detectado ou retire falhou.
  }

  let total = 0
  const vistos = new Set<string>()
  for (const arquivo of dados.data ?? []) {
    for (const resultado of arquivo.results ?? []) {
      const nome = resultado.component ?? "biblioteca"
      const versao = resultado.version ?? "?"
      const vulns = resultado.vulnerabilities ?? []
      if (vulns.length === 0) continue
      const url = urlDoArquivo(bundles, arquivo.file ?? "")
      const chave = `${nome}@${versao}|${url}`
      if (vistos.has(chave)) continue
      vistos.add(chave)

      const pior = vulns
        .map((v) => severidade(v.severity))
        .sort((a, b) => ORDEM.indexOf(a) - ORDEM.indexOf(b))[0] ?? "MEDIUM"
      const cves = [...new Set(vulns.flatMap((v) => v.identifiers?.CVE ?? []))].slice(0, 8)
      const resumo = vulns.map((v) => v.identifiers?.summary).filter(Boolean).slice(0, 3).join(" | ")

      total += 1
      await achadoInfra(
        ctx,
        {
          title: `Biblioteca JS vulnerável: ${nome} ${versao}`,
          severity: pior,
          tool: "retire",
          cwe: "CWE-1104",
          url,
          asset: ctx.alvo,
          description: `${nome} ${versao} tem ${vulns.length} vulnerabilidade(s) conhecida(s)${cves.length ? ` (${cves.join(", ")})` : ""}. ${resumo}`.trim(),
          reproduction: montarReproducao([
            `Baixe o script:\n   curl -s "${url}" -o /tmp/lib.js`,
            "Rode: retire --jspath /tmp --outputformat text",
            `Confirme ${nome} ${versao} listado com vulnerabilidades.`,
          ]),
          remediation: `Atualize ${nome} para a versão corrigida mais recente e remova cópias antigas do bundle.`,
          raw: { nome, versao, cves, vulnerabilidades: vulns.length },
        },
        JSON.stringify({ arquivo: url, componente: nome, versao, vulnerabilidades: vulns }).slice(0, 8_000)
      )
    }
  }

  await registrarCoverage(
    scanId,
    "retire",
    total > 0 ? "tested" : "clean",
    `${bundles.origem.size} bundle(s) analisados; ${total} biblioteca(s) vulnerável(is).`
  )
}
