import { join } from "node:path"
import { readFile } from "node:fs/promises"

import { checarCancelamento } from "../../cancel"
import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto, Severidade } from "../contexto"
import { achadoInfra, hostsVivos } from "../infra/comum"
import { pularSemProxy } from "../util"

const MAX_HOSTS = 2
const MAX_ACHADOS = 15
/** Já cobertos pelo check de headers do próprio scanner. */
const RUIDO = /x-frame-options|x-content-type-options|strict-transport|anti-clickjacking|x-xss-protection|content-security-policy|referrer-policy|permissions-policy/i

type Vuln = { id?: string; method?: string; url?: string; msg?: string; references?: string }
type HostNikto = { host?: string; port?: string | number; vulnerabilities?: Vuln[] }

function severidadeDe(msg: string): Severidade {
  if (/cve-\d|remote code|rce|sql injection|backdoor|shell/i.test(msg)) return "HIGH"
  if (/default (?:file|credential|password)|exposed|disclos|backup|\.git|\.env|admin|phpinfo|directory (?:index|listing)/i.test(msg)) return "MEDIUM"
  return "LOW"
}

/**
 * Nikto com tuning restrito a arquivos interessantes, misconfig, divulgação de
 * informação e identificação de software (sem DoS, injeção ou execução).
 */
export async function etapaNikto(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (await pularSemProxy(ctx, "nikto", "nikto")) return
  if (!(await ferramentaDisponivel("nikto"))) {
    await registrarCoverage(scanId, "nikto", "skipped", "Binário nikto ausente.")
    return
  }
  const hosts = hostsVivos(ctx, MAX_HOSTS)
  if (hosts.length === 0) {
    await registrarCoverage(scanId, "nikto", "skipped", "Nenhum host vivo.")
    return
  }

  let total = 0
  const vistos = new Set<string>()
  for (const host of hosts) {
    await checarCancelamento(scanId)
    const saida = join(ctx.diretorio, `nikto-${host.replace(/[^a-z0-9.-]/gi, "_")}.json`)
    await executarFerramenta({
      scanId,
      tool: "nikto",
      args: [
        "-h", `https://${host}`, "-ssl", "-nointeractive", "-ask", "no",
        "-Tuning", "123b", "-maxtime", "240s", "-timeout", "8",
        "-Format", "json", "-output", saida,
      ],
      timeoutMs: 280_000,
    })

    let hostsJson: HostNikto[] = []
    try {
      const bruto = JSON.parse(await readFile(saida, "utf8")) as unknown
      hostsJson = Array.isArray(bruto) ? (bruto as HostNikto[]) : [bruto as HostNikto]
    } catch {
      continue
    }

    for (const h of hostsJson) {
      for (const v of h.vulnerabilities ?? []) {
        const msg = (v.msg ?? "").trim()
        if (!msg || RUIDO.test(msg) || total >= MAX_ACHADOS) continue
        const chave = `${host}|${v.url}|${msg.slice(0, 80)}`
        if (vistos.has(chave)) continue
        vistos.add(chave)
        total += 1

        const url = `https://${host}${v.url?.startsWith("/") ? v.url : `/${v.url ?? ""}`}`
        await achadoInfra(
          ctx,
          {
            title: `Nikto: ${msg.slice(0, 110)}`,
            severity: severidadeDe(msg),
            tool: "nikto",
            cwe: "CWE-200",
            url,
            asset: host,
            description: `${msg}${v.references ? ` Referências: ${v.references}` : ""}`,
            reproduction: montarReproducao([
              `Acesse o caminho:\n   curl -si "${url}"`,
              "Confirme que a resposta corresponde ao descrito (o Nikto casa por assinatura; valide manualmente).",
            ]),
            remediation: "Remova o arquivo/serviço exposto ou restrinja o acesso e revise a configuração do servidor.",
            raw: { id: v.id ?? null, metodo: v.method ?? null },
          },
          JSON.stringify(v)
        )
      }
    }
  }

  await registrarCoverage(scanId, "nikto", total > 0 ? "tested" : "clean", `${hosts.length} host(s); ${total} item(ns) reportado(s).`)
}
