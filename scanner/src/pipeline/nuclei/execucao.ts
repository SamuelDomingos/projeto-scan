import { join } from "node:path"

import { gravarFinding } from "../../ai-steps"
import { checarCancelamento } from "../../cancel"
import { config } from "../../config"
import { emitirEvento } from "../../events"
import { registrarEvidence } from "../../graph"
import { executarFerramenta } from "../../runner"
import type { Contexto } from "../contexto"
import { arquivoDeEntrada, comProxy, lerLinhas } from "../util"
import type { Passada } from "./passadas"
import { converterNuclei } from "./resultado"

export type ResumoExecucao = {
  encontrados: number
  lotesOk: number
  lotesComProblema: number
  lotesTotal: number
  semTemplates: boolean
}

/** Executa o tabuleiro de passadas em lotes, gravando achados e eventos. */
export async function executarPassadas(
  ctx: Contexto,
  urls: string[],
  passadas: Passada[]
): Promise<ResumoExecucao> {
  const { scanId } = ctx

  let encontrados = 0
  let lotesOk = 0
  let lotesComProblema = 0
  let lotesTotal = 0
  let semTemplates = false
  const vistos = new Set<string>()

  for (const passada of passadas) {
    if (semTemplates) break
    if ((!passada.tags || passada.tags.length === 0) && (!passada.templates || passada.templates.length === 0)) {
      continue
    }

    // Teto de URLs por passada: template demais em URL demais só gera timeout.
    const alvoUrls = urls.slice(0, passada.maxUrls)
    const lotes: string[][] = []
    for (let inicio = 0; inicio < alvoUrls.length; inicio += passada.lote) {
      lotes.push(alvoUrls.slice(inicio, inicio + passada.lote))
    }
    lotesTotal += lotes.length

    for (const [indice, lote] of lotes.entries()) {
      if (semTemplates) break
      await checarCancelamento(scanId)

      const entrada = await arquivoDeEntrada(
        ctx.diretorio,
        `urls-${passada.rotulo}-${indice}.txt`,
        lote
      )
      const saida = join(
        ctx.diretorio,
        `nuclei-${passada.rotulo}-${indice}.jsonl`
      )

      const args = [
        "-l",
        entrada,
        "-jsonl",
        "-o",
        saida,
        "-silent",
        "-severity",
        passada.severidade,
        "-timeout",
        "6",
        "-retries",
        "1",
        "-c",
        "25",
        // Sem interactsh: templates OOB ficam esperando callback e travam o
        // lote até o timeout (medido: 302s → 203s nas mesmas 3 URLs).
        "-ni",
        "-duc",
        // Política do produto: nada de DoS/rajada contra o alvo. `intrusive`
        // cobre templates que provocam crash (ex.: PHP2Shell "Active Crash
        // Detection") — não rodam.
        "-etags",
        "dos,intrusive",
      ]

      if (passada.templates && passada.templates.length > 0) {
        for (const dir of passada.templates) args.push("-t", dir)
      } else {
        args.push("-tags", (passada.tags ?? []).join(","))
      }

      const resultado = await executarFerramenta({
        scanId,
        tool: "nuclei",
        // Estrutural (setup/exposição/default-login) é pré-auth: sem cookie,
        // senão a página de login autenticada redireciona e o template falha.
        args: comProxy("nuclei", args, ctx, {
          semCookie: passada.rotulo !== "ativas",
        }),
        timeoutMs: Math.min(config.toolTimeoutMs, passada.timeout),
      })

      if (resultado.status === "OK") lotesOk += 1
      else lotesComProblema += 1

      // Imagem sem templates: todas as passadas falham em ~0,4s. Não é
      // timeout — registrar motivo honesto e parar de insistir.
      if (/no templates provided/i.test(`${resultado.stdout}\n${resultado.stderr}`)) {
        semTemplates = true
        break
      }

      const linhasArquivo = await lerLinhas(saida)
      const linhasNuclei =
        linhasArquivo.length > 0
          ? linhasArquivo
          : resultado.stdout.split(/\r?\n/)

      for (const linha of linhasNuclei) {
        const finding = converterNuclei(linha, ctx.alvo)
        if (!finding) continue

        const chave = `${finding.title}|${finding.url ?? ""}`
        if (vistos.has(chave)) continue
        vistos.add(chave)

        const findingId = await gravarFinding(ctx, finding)
        if (!findingId) continue
        await registrarEvidence(
          scanId,
          "HTTP",
          linha.slice(0, 20_000),
          findingId
        )
        encontrados += 1
      }

      await emitirEvento(scanId, {
        type: "step.info",
        step: "nuclei",
        message: `${passada.rotulo} ${indice + 1}/${lotes.length}: ${lote.length} URL(s), ${encontrados} achado(s) acumulado(s).`,
        severity: resultado.status === "OK" ? undefined : "warn",
      })
    }
  }

  return { encontrados, lotesOk, lotesComProblema, lotesTotal, semTemplates }
}
