import { readFile, writeFile } from "node:fs/promises"
import net from "node:net"
import { join } from "node:path"

import { config } from "../config"
import { atualizarStats } from "../db"
import { emitirEvento } from "../events"
import { listarAtivos, registrarCoverage } from "../graph"
import { normalizarHost } from "../guard"
import { FERRAMENTAS_PERMITIDAS, type Ferramenta } from "../runner"
import type { ScanRow, TipoAtivo } from "../db"
import type { Contexto } from "./contexto"

export async function salvarStats(ctx: Contexto, etapa: number): Promise<void> {
  await atualizarStats(ctx.scanId, { ...ctx.stats, stepAtual: etapa })
}

/** Etapas pesadas que a retomada pode pular (ordem de execução). */
export const ETAPAS_PESADAS = [
  "recon",
  "osint",
  "fingerprint",
  "crawl",
  "discovery",
  "nuclei",
] as const

export type EtapaPesada = (typeof ETAPAS_PESADAS)[number]

/** true quando a etapa já foi concluída no scan anterior. */
export function etapaPulada(scan: ScanRow, etapa: EtapaPesada): boolean {
  if (!scan.resumeFrom) return false
  const indiceResume = ETAPAS_PESADAS.indexOf(scan.resumeFrom as EtapaPesada)
  const indiceEtapa = ETAPAS_PESADAS.indexOf(etapa)
  if (indiceResume < 0) return false
  return indiceEtapa <= indiceResume
}

/**
 * "De onde parou": o scan novo começa vazio, então a superfície do anterior
 * (URLs, hosts, tecnologias) é reidratada do grafo antes das etapas seguintes.
 */
export async function reidratarContexto(ctx: Contexto, origem: string): Promise<number> {
  const ativos = await listarAtivos(origem)

  for (const ativo of ativos) {
    if (ativo.type === "URL") {
      ctx.urls.add(ativo.value)
      try {
        const host = new URL(ativo.value).hostname.toLowerCase()
        ctx.vivos.add(host)
        ctx.hosts.add(host)
      } catch {
        // URL antiga inválida: mantém no conjunto, mas não deriva host.
      }
      if (ativo.value.includes("?")) ctx.urlsComParametros.add(ativo.value)
    } else if (
      ativo.type === "DOMAIN" ||
      ativo.type === "SUBDOMAIN" ||
      ativo.type === "IP"
    ) {
      ctx.hosts.add(ativo.value)
    } else if (ativo.type === "TECHNOLOGY") {
      ctx.tecnologias.add(ativo.value)
    }
  }

  ctx.stats.hostsVivos = ctx.vivos.size
  ctx.stats.urls = ctx.urls.size
  ctx.stats.parametros = ctx.urlsComParametros.size

  return ativos.length
}

export function ehDominio(host: string): boolean {
  if (net.isIP(host)) return false
  return host.split(".").filter(Boolean).length <= 2
}

export function tipoDoAlvo(host: string): TipoAtivo {
  if (net.isIP(host)) return "IP"
  return ehDominio(host) ? "DOMAIN" : "SUBDOMAIN"
}

export function limitar<T>(itens: T[], maximo: number): T[] {
  return itens.slice(0, Math.max(0, maximo))
}

export function limparAnsi(texto: string): string {
  return texto.replace(/\x1b\[[0-9;]*m/g, "")
}

/** URL que encerra a sessão: nunca entra no crawl/DAST (mataria o login). */
export function rotaDeLogout(url: string): boolean {
  return /logout|signout|sign-out|logoff|sair|encerrar-sessao/i.test(url)
}

// ---------------------------------------------------------------------------
// Reprodução: passos objetivos, sem payload destrutivo
// ---------------------------------------------------------------------------

export function citarArgumento(argumento: string): string {
  return /^[A-Za-z0-9_./:=@%+-]+$/.test(argumento)
    ? argumento
    : `"${argumento.replace(/"/g, '\\"')}"`
}

/** Remove proxy da reprodução: credencial de egress não vai para o relatório. */
export function argumentosSemProxy(args: string[]): string[] {
  const saida: string[] = []

  for (let indice = 0; indice < args.length; indice += 1) {
    const argumento = args[indice] ?? ""
    if (argumento === "-proxy" || argumento === "--proxy") {
      indice += 1
      continue
    }
    if (argumento.startsWith("-proxy=") || argumento.startsWith("--proxy=")) continue
    saida.push(argumento)
  }

  return saida
}

export function comandoExecutado(tool: Ferramenta, args: string[]): string {
  return [tool, ...argumentosSemProxy(args).map(citarArgumento)].join(" ")
}

export function hostDoUrl(url: string): string | null {
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

export function temParametros(url: string): boolean {
  try {
    return [...new URL(url).searchParams.keys()].length > 0
  } catch {
    return false
  }
}

export function parametrosDoUrl(url: string): string {
  try {
    const nomes = [...new URL(url).searchParams.keys()]
    return nomes.length > 0 ? nomes.join(", ") : "parâmetros da URL"
  } catch {
    return "parâmetros da URL"
  }
}

// ---------------------------------------------------------------------------
// Egress: proxy por ferramenta, decidido em um único lugar
// ---------------------------------------------------------------------------

/** Ferramentas cuja CLI aceita proxy; as demais são puladas para não vazar IP. */
export const FERRAMENTAS_COM_PROXY = new Set<Ferramenta>([
  "naabu",
  "httpx",
  "katana",
  "ffuf",
  "nuclei",
  "sqlmap",
  "dalfox",
  "commix",
])

export function argumentosDeProxy(tool: Ferramenta, proxyUrl: string): string[] {
  switch (tool) {
    case "sqlmap":
    case "commix":
      return [`--proxy=${proxyUrl}`]
    case "dalfox":
      return ["--proxy", proxyUrl]
    default:
      return ["-proxy", proxyUrl]
  }
}

/**
 * Acrescenta o proxy da CLI quando o egress é indireto e a sessão do login
 * automático quando existe. Um único ponto decide os extras de linha de
 * comando de qualquer ferramenta do pipeline.
 */
export function comProxy(
  tool: Ferramenta,
  args: string[],
  ctx: Contexto,
  opcoes?: { semCookie?: boolean }
): string[] {
  const base =
    ctx.egress === "direct" || !ctx.proxyUrl
      ? args
      : [...args, ...argumentosDeProxy(tool, ctx.proxyUrl)]
  return opcoes?.semCookie ? base : comCookie(ctx, tool, base)
}

/**
 * Propaga o cookie da sessão autenticada (etapaLogin). Só quando o cookie
 * pertence ao alvo do scan. Katana recebe arquivo de header ("-H arquivo",
 * formato `Cookie: valor`); sqlmap/commix/dalfox levam o flag de cookie;
 * httpx/ffuf/nuclei levam `-H "Cookie: ..."`.
 */
export function comCookie(ctx: Contexto, tool: Ferramenta, args: string[]): string[] {
  const cookie = cookieDoAlvo(ctx)
  if (!cookie) return args

  switch (tool) {
    case "sqlmap":
      return [...args, `--cookie=${cookie}`]
    case "commix":
      // `--headers` corrompe o cookie no commix; o flag nativo funciona.
      return [...args, `--cookie=${cookie}`]
    case "dalfox":
      return [...args, "-C", cookie]
    case "katana":
      return [...args, "-H", join(ctx.diretorio, "cookie-headers.txt")]
    case "httpx":
    case "ffuf":
    case "nuclei":
      return [...args, "-H", `Cookie: ${cookie}`]
    default:
      return args
  }
}

/** Cookie só serve para o host do scan (mesmo host ou subdomínio dele). */
export function cookieDoAlvo(ctx: Contexto): string | null {
  if (!ctx.cookie || !ctx.cookieHost) return null
  const alvo = normalizarHost(ctx.alvo)
  const host = ctx.cookieHost
  if (host === alvo || alvo.endsWith(`.${host}`) || host.endsWith(`.${alvo}`)) {
    return ctx.cookie
  }
  return null
}

/** Devolve true quando a etapa deve ser pulada por falta de suporte a proxy. */
export async function pularSemProxy(
  ctx: Contexto,
  tool: Ferramenta,
  passo: string
): Promise<boolean> {
  if (ctx.egress === "direct" || FERRAMENTAS_COM_PROXY.has(tool)) return false

  await registrarCoverage(ctx.scanId, tool, "skipped", "sem suporte a proxy", null)
  await emitirEvento(ctx.scanId, {
    type: "step.info",
    step: passo,
    message: `${tool} pulada: sem suporte a proxy (egress ${ctx.egress}).`,
    severity: "warn",
  })
  return true
}

/** Alvos de um scan ativo: o target com esquema, ou https/http sobre o host. */
export function alvosDoTarget(ctx: Contexto): string[] {
  const bruto = (ctx.scan.target || "").trim()
  if (/^https?:\/\//i.test(bruto)) return [bruto]
  return [`https://${ctx.alvo}`, `http://${ctx.alvo}`]
}

/**
 * Escopo real do scan: o alvo e o domínio cadastrado (mais subdomínios).
 * Impede que o crawl arraste CDNs, pixels e analytics de terceiros para o DAST.
 */
export function hostEmEscopo(host: string, ctx: Contexto): boolean {
  const alvo = normalizarHost(host)
  if (!alvo) return false

  const bases = [normalizarHost(ctx.alvo), normalizarHost(ctx.scan.domainName ?? "")]

  for (const base of bases) {
    if (!base) continue
    if (alvo === base || alvo.endsWith(`.${base}`)) return true

    const semWww = base.startsWith("www.") ? base.slice(4) : null
    if (semWww && (alvo === semWww || alvo.endsWith(`.${semWww}`))) return true
  }

  return false
}

export function urlEmEscopo(url: string, ctx: Contexto): boolean {
  try {
    return hostEmEscopo(new URL(url).hostname, ctx)
  } catch {
    return false
  }
}



export async function lerLinhas(caminho: string): Promise<string[]> {
  try {
    const conteudo = await readFile(caminho, "utf8")
    return conteudo.split(/\r?\n/).filter((linha) => linha.trim())
  } catch {
    return []
  }
}

export async function escreverLista(
  caminho: string,
  itens: string[]
): Promise<void> {
  const unicos = [...new Set(itens.filter(Boolean))]
  await writeFile(caminho, `${unicos.join("\n")}\n`, "utf8")
}

export async function arquivoDeEntrada(
  diretorio: string,
  nome: string,
  itens: string[]
): Promise<string> {
  const caminho = join(diretorio, nome)
  await escreverLista(caminho, itens)
  return caminho
}
