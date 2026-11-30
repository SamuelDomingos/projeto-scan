import { lookup } from "node:dns/promises"
import net from "node:net"

import { config } from "./config"

export type ResultadoEscopo =
  | { permitido: true; host: string; enderecos: string[] }
  | { permitido: false; host: string; motivo: string }

/** Normaliza o alvo para host puro (sem protocolo, caminho, porta ou ponto final). */
export function normalizarHost(alvo: string): string {
  const semEspaco = alvo.trim().toLowerCase()
  const semProtocolo = semEspaco.replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
  const semCaminho = semProtocolo.split("/")[0] ?? ""
  const semPorta = semCaminho.replace(/:\d+$/, "")
  const semBrackets = semPorta.replace(/^\[|\]$/g, "")
  return semBrackets.replace(/\.$/, "")
}

export function hostNaAllowlist(host: string): boolean {
  return config.allowlist.some(
    (entrada) => host === entrada || host.endsWith(`.${entrada}`)
  )
}

export function enderecoPrivado(endereco: string): boolean {  const ip = net.isIP(endereco)
  if (ip === 4) {
    const [a, b] = endereco.split(".").map(Number)
    if (a === 10 || a === 127 || a === 0) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 169 && b === 254) return true
    return false
  }
  if (ip === 6) {
    const normalizado = endereco.toLowerCase()
    if (normalizado === "::1" || normalizado === "::") return true
    if (normalizado.startsWith("fc") || normalizado.startsWith("fd")) return true
    if (normalizado.startsWith("fe8") || normalizado.startsWith("fe9")) return true
    if (normalizado.startsWith("fea") || normalizado.startsWith("feb")) return true
    return false
  }
  return false
}

/**
 * Decide se o worker pode tocar o alvo. Nenhuma autorização de rede acontece
 * sem passar por aqui: modo lab exige allowlist; privados exigem flag.
 */
export async function validarEscopo(alvo: string): Promise<ResultadoEscopo> {
  const host = normalizarHost(alvo)

  if (!host) return { permitido: false, host, motivo: "Alvo vazio" }

  const naAllowlist = hostNaAllowlist(host)

  if (config.scanMode === "lab" && !naAllowlist) {
    return {
      permitido: false,
      host,
      motivo: `Modo lab: "${host}" não está em SCAN_LAB_ALLOWLIST.`,
    }
  }

  let enderecos: string[] = []

  if (net.isIP(host)) {
    enderecos = [host]
  } else {
    try {
      enderecos = (await lookup(host, { all: true, verbatim: true })).map(
        (item) => item.address
      )
    } catch {
      return {
        permitido: false,
        host,
        motivo: `Host "${host}" não resolveu em DNS.`,
      }
    }
  }

  if (enderecos.length === 0) {
    return { permitido: false, host, motivo: `Host "${host}" sem endereço.` }
  }

  const privados = enderecos.filter(enderecoPrivado)

  if (privados.length > 0 && !config.allowPrivate) {
    return {
      permitido: false,
      host,
      motivo: `Alvo resolve para endereço privado (${privados.join(", ")}) e SCAN_ALLOW_PRIVATE não está ligado.`,
    }
  }

  return { permitido: true, host, enderecos }
}

/** Estrutura mínima usada pelas checagens para decidir escopo de URL. */
export type EscopoUrls = {
  alvo: string
  hosts: Set<string>
}

/**
 * Host dentro do escopo: o próprio alvo, subdomínio dele ou host já
 * descoberto pelo reconhecimento. IP privado literal exige SCAN_ALLOW_PRIVATE.
 */
export function hostEmEscopo(host: string, escopo: EscopoUrls): boolean {
  const normalizado = normalizarHost(host)
  if (!normalizado) return false

  if (net.isIP(normalizado) && enderecoPrivado(normalizado) && !config.allowPrivate) {
    return false
  }

  const alvo = normalizarHost(escopo.alvo)
  if (normalizado === alvo) return true
  if (alvo && normalizado.endsWith(`.${alvo}`)) return true

  return escopo.hosts.has(normalizado)
}

/** Só http(s) e só host em escopo: nenhuma checagem toca URL fora do alvo. */
export function urlEmEscopo(url: string, escopo: EscopoUrls): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false
    return hostEmEscopo(parsed.hostname, escopo)
  } catch {
    return false
  }
}
