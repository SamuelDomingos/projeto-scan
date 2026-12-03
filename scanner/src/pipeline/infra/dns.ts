import { resolveCaa, resolveMx, resolveTxt } from "node:dns/promises"

import { checarCancelamento } from "../../cancel"
import { registrarCoverage, registrarObservacao } from "../../graph"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto } from "../contexto"
import { ehDominio } from "../util"
import { achadoInfra } from "./comum"

async function txt(nome: string): Promise<string[]> {
  try {
    const registros = await resolveTxt(nome)
    return registros.map((partes) => partes.join(""))
  } catch {
    return []
  }
}

/**
 * E-mail/DNS do domínio: SPF, DMARC e CAA (consulta DNS comum, só leitura) e
 * transferência de zona (AXFR) via dnsrecon. Só roda em alvo que é domínio.
 */
export async function auditarDns(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  const dominio = (ctx.scan.domainName || ctx.alvo).toLowerCase()

  if (!ehDominio(dominio)) {
    await registrarCoverage(scanId, "email-auth", "skipped", "Alvo não é um domínio (IP/host interno).")
    await registrarCoverage(scanId, "dns-zone-transfer", "skipped", "Alvo não é um domínio (IP/host interno).")
    return
  }

  if (ctx.egress !== "direct") {
    await registrarCoverage(scanId, "email-auth", "skipped", "egress não direct: consulta DNS não passa por proxy.")
    await registrarCoverage(scanId, "dns-zone-transfer", "skipped", "egress não direct: dnsrecon sem suporte a proxy.")
    return
  }

  await checarCancelamento(scanId)

  const mx = await resolveMx(dominio).catch(() => [])
  const enviaEmail = mx.length > 0
  const registros = await txt(dominio)
  const spf = registros.find((valor) => /^v=spf1\b/i.test(valor.trim()))
  const dmarc = (await txt(`_dmarc.${dominio}`)).find((valor) => /^v=DMARC1\b/i.test(valor.trim()))
  const caa = await resolveCaa(dominio).catch(() => [])

  await registrarObservacao(scanId, null, "dns", `Autenticação de e-mail de ${dominio}`, {
    mx: mx.map((item) => item.exchange),
    spf: spf ?? null,
    dmarc: dmarc ?? null,
    caa: caa.length,
  })

  let achados = 0
  const base = {
    tool: "dns",
    cwe: "CWE-290",
    url: null,
    asset: dominio,
  } as const
  const reproDig = (tipo: string, nome: string) =>
    montarReproducao([`Consulte o registro:\n   dig +short ${tipo} ${nome}`, "Confirme a ausência ou o valor frouxo."])

  if (!spf) {
    achados += 1
    await achadoInfra(
      ctx,
      {
        ...base,
        title: `SPF ausente em ${dominio}`,
        severity: enviaEmail ? "MEDIUM" : "LOW",
        description: "Sem registro SPF, qualquer servidor pode enviar e-mail se passando pelo domínio.",
        reproduction: reproDig("TXT", dominio),
        remediation: 'Publique TXT "v=spf1 ... -all" listando só os remetentes legítimos.',
      },
      `TXT ${dominio}: ${registros.join(" | ") || "(vazio)"}`
    )
  } else if (/(^|\s)\+all\b/i.test(spf) || /(^|\s)\?all\b/i.test(spf)) {
    achados += 1
    await achadoInfra(
      ctx,
      {
        ...base,
        title: `SPF permissivo em ${dominio}`,
        severity: "HIGH",
        description: "O SPF termina em +all/?all e autoriza qualquer origem a enviar pelo domínio.",
        reproduction: reproDig("TXT", dominio),
        remediation: "Troque o mecanismo final por -all (ou ~all durante a transição).",
      },
      `SPF: ${spf}`
    )
  }

  if (!dmarc) {
    achados += 1
    await achadoInfra(
      ctx,
      {
        ...base,
        title: `DMARC ausente em ${dominio}`,
        severity: enviaEmail ? "MEDIUM" : "LOW",
        description: "Sem DMARC o domínio não instrui receptores a rejeitar e-mail forjado.",
        reproduction: reproDig("TXT", `_dmarc.${dominio}`),
        remediation: "Publique _dmarc com v=DMARC1; p=quarantine (depois reject) e um endereço rua.",
      },
      `TXT _dmarc.${dominio}: (vazio)`
    )
  } else if (/;\s*p\s*=\s*none\b/i.test(dmarc) || /^v=DMARC1;\s*p\s*=\s*none\b/i.test(dmarc)) {
    achados += 1
    await achadoInfra(
      ctx,
      {
        ...base,
        title: `DMARC em modo monitoramento (p=none) em ${dominio}`,
        severity: "LOW",
        description: "A política p=none só monitora: e-mail forjado continua sendo entregue.",
        reproduction: reproDig("TXT", `_dmarc.${dominio}`),
        remediation: "Evolua para p=quarantine e depois p=reject após validar os remetentes.",
      },
      `DMARC: ${dmarc}`
    )
  }

  if (caa.length === 0) {
    await registrarObservacao(scanId, null, "dns", `Sem registro CAA em ${dominio}`, { dominio })
  }

  await registrarCoverage(
    scanId,
    "email-auth",
    achados > 0 ? "tested" : "clean",
    `SPF ${spf ? "ok" : "ausente"}, DMARC ${dmarc ? "ok" : "ausente"}, ${achados} problema(s).`
  )

  await transferenciaDeZona(ctx, dominio)
}

async function transferenciaDeZona(ctx: Contexto, dominio: string): Promise<void> {
  const { scanId } = ctx

  if (!(await ferramentaDisponivel("dnsrecon"))) {
    await registrarCoverage(scanId, "dns-zone-transfer", "skipped", "Binário dnsrecon ausente.")
    return
  }

  await checarCancelamento(scanId)
  const resultado = await executarFerramenta({
    scanId,
    tool: "dnsrecon",
    args: ["-d", dominio, "-t", "axfr"],
    timeoutMs: 90_000,
  })

  const saida = `${resultado.stdout}\n${resultado.stderr}`
  const sucesso = /zone transfer was successful|zone transfer successful/i.test(saida)

  if (sucesso) {
    await achadoInfra(
      ctx,
      {
        title: `Transferência de zona DNS (AXFR) permitida em ${dominio}`,
        severity: "HIGH",
        tool: "dnsrecon",
        cwe: "CWE-200",
        url: null,
        asset: dominio,
        description: "Um servidor de nomes entregou a zona completa a um cliente anônimo, expondo todos os hosts internos e externos.",
        reproduction: montarReproducao([
          `Liste os NS:\n   dig +short NS ${dominio}`,
          `Tente a transferência:\n   dig AXFR ${dominio} @<ns>`,
          "Confirme que a zona completa foi devolvida.",
        ]),
        remediation: "Restrinja AXFR por IP (allow-transfer) aos servidores secundários e exija TSIG.",
      },
      saida.slice(0, 4_000)
    )
  }

  await registrarCoverage(
    scanId,
    "dns-zone-transfer",
    sucesso ? "tested" : "clean",
    sucesso ? "AXFR permitido por ao menos um NS." : "Nenhum NS permitiu transferência de zona."
  )
}
