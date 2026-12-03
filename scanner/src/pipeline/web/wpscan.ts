import { join } from "node:path"
import { readFile } from "node:fs/promises"

import { checarCancelamento } from "../../cancel"
import { config } from "../../config"
import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto, Severidade } from "../contexto"
import { achadoInfra } from "../infra/comum"
import { cookieDoAlvo, pularSemProxy } from "../util"

type Vuln = { title?: string; references?: { cve?: string[] } }
type Componente = { slug?: string; version?: { number?: string } | null; vulnerabilities?: Vuln[] }
type SaidaWp = {
  version?: { number?: string; vulnerabilities?: Vuln[] } | null
  main_theme?: Componente | null
  plugins?: Record<string, Componente>
  themes?: Record<string, Componente>
  interesting_findings?: { url?: string; to_s?: string; type?: string }[]
}

const sev = (titulo: string): Severidade =>
  /rce|remote code|sql ?injection|arbitrary file|auth(?:entication)? bypass|privilege escalation/i.test(titulo) ? "HIGH" : "MEDIUM"

/** WordPress: núcleo, plugins e temas vulneráveis; backups e dumps expostos. */
export async function etapaWpscan(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  const ehWp = [...ctx.tecnologias].some((t) => t.toLowerCase().includes("wordpress"))
  if (!ehWp) {
    await registrarCoverage(scanId, "wpscan", "skipped", "WordPress não detectado no fingerprint.")
    return
  }
  if (await pularSemProxy(ctx, "wpscan", "wpscan")) return
  if (!(await ferramentaDisponivel("wpscan"))) {
    await registrarCoverage(scanId, "wpscan", "skipped", "Binário wpscan ausente.")
    return
  }

  const url = [...ctx.vivos][0] ? `https://${[...ctx.vivos][0]}` : `https://${ctx.alvo}`
  await checarCancelamento(scanId)
  const saida = join(ctx.diretorio, "wpscan.json")
  const cookie = cookieDoAlvo(ctx)
  await executarFerramenta({
    scanId,
    tool: "wpscan",
    args: [
      "--url", url, "--no-update", "--format", "json", "--output", saida,
      "--random-user-agent", "--throttle", "300", "--request-timeout", "15",
      "--enumerate", "vp,vt,cb,dbe", "--plugins-detection", "passive",
      ...(config.wpscanToken ? ["--api-token", config.wpscanToken] : []),
      ...(cookie ? ["--cookie-string", cookie] : []),
    ],
    timeoutMs: 280_000,
  })

  let dados: SaidaWp = {}
  try {
    dados = JSON.parse(await readFile(saida, "utf8")) as SaidaWp
  } catch {
    await registrarCoverage(scanId, "wpscan", "clean", "wpscan sem saída (alvo bloqueou ou não é WordPress).")
    return
  }

  let total = 0
  const reportar = async (nome: string, versao: string | undefined, vulns: Vuln[]) => {
    for (const v of vulns.slice(0, 5)) {
      const titulo = v.title ?? "vulnerabilidade"
      total += 1
      await achadoInfra(
        ctx,
        {
          title: `WordPress ${nome}${versao ? ` ${versao}` : ""}: ${titulo.slice(0, 100)}`,
          severity: sev(titulo),
          tool: "wpscan",
          cwe: "CWE-1104",
          url,
          asset: ctx.alvo,
          description: `${nome}${versao ? ` ${versao}` : ""} tem vulnerabilidade conhecida: ${titulo}${v.references?.cve?.length ? ` (CVE-${v.references.cve.join(", CVE-")})` : ""}.`,
          reproduction: montarReproducao([
            `Rode: wpscan --url ${url} --enumerate vp,vt`,
            `Confirme ${nome}${versao ? ` ${versao}` : ""} e a vulnerabilidade listada.`,
          ]),
          remediation: "Atualize o componente para a versão corrigida ou remova-o se não for usado.",
          raw: { componente: nome, versao: versao ?? null, titulo },
        },
        JSON.stringify(v)
      )
    }
  }

  if (dados.version?.vulnerabilities?.length) await reportar("núcleo", dados.version.number, dados.version.vulnerabilities)
  for (const [slug, c] of Object.entries(dados.plugins ?? {})) {
    if (c.vulnerabilities?.length) await reportar(`plugin ${slug}`, c.version?.number, c.vulnerabilities)
  }
  for (const [slug, c] of Object.entries(dados.themes ?? {})) {
    if (c.vulnerabilities?.length) await reportar(`tema ${slug}`, c.version?.number, c.vulnerabilities)
  }
  for (const item of dados.interesting_findings ?? []) {
    if (!/config_backup|db_export|debug_log/i.test(item.type ?? "")) continue
    total += 1
    await achadoInfra(
      ctx,
      {
        title: `WordPress expõe ${item.to_s ?? item.type} em ${item.url ?? url}`,
        severity: "HIGH",
        tool: "wpscan",
        cwe: "CWE-538",
        url: item.url ?? url,
        asset: ctx.alvo,
        description: `O wpscan encontrou ${item.type} acessível: ${item.to_s ?? ""}.`,
        reproduction: montarReproducao([`Acesse:\n   curl -si "${item.url ?? url}"`, "Confirme o conteúdo sensível."]),
        remediation: "Remova o arquivo do webroot e rotacione credenciais que estavam nele.",
        raw: { tipo: item.type },
      },
      JSON.stringify(item)
    )
  }

  await registrarCoverage(scanId, "wpscan", total > 0 ? "tested" : "clean", `${total} problema(s) no WordPress.`)
}
