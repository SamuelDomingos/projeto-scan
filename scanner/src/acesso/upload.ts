import { randomBytes } from "node:crypto"

import { gravarFinding } from "../ai-steps"
import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage, registrarEvidence } from "../graph"
import { urlEmEscopo } from "../guard"
import { requisitar } from "../http"
import { montarReproducao } from "../repro"
import { executarFerramenta, ferramentaDisponivel } from "../runner"
import type { Contexto } from "../pipeline"
import {
  MARCADOR_NEGADO,
  MARCADOR_TOKEN,
  MAX_ALVOS_DOM,
  MAX_ALVOS_IDOR,
  MAX_FORMULARIOS_CSRF,
  MAX_UPLOADS,
  MAX_ARMAZENADO,
  NOME_OBJETO,
  PARAMETRO_OBJETO,
  SINAL_DE_DADOS,
  TIMEOUT,
  autorizado,
  segredo,
} from "./comum"

// ---------------------------------------------------------------------------
// Upload
// ---------------------------------------------------------------------------

export async function checarUpload(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!autorizado(ctx)) {
    await registrarCoverage(
      scanId,
      "upload",
      "skipped",
      "exige intensity=aggressive + authorizationExploit"
    )
    return
  }

  if (ctx.formulariosUpload.length === 0) {
    await registrarCoverage(scanId, "upload", "skipped", "nenhum formulário com campo de arquivo")
    return
  }

  let realizados = 0

  for (const form of ctx.formulariosUpload.slice(0, MAX_UPLOADS)) {
    await checarCancelamento(scanId)
    if (!urlEmEscopo(form.action, ctx)) continue

    const nome = `pscan-${segredo()}.txt`
    const conteudo = `project-scan upload test ${segredo()}\n`
    const dados = new FormData()
    for (const [campo, valor] of new URLSearchParams(form.data)) {
      dados.set(campo, valor)
    }
    dados.set(form.arquivo, new Blob([conteudo], { type: "text/plain" }), nome)

    let status = 0
    let corpo = ""
    try {
      const resposta = await fetch(form.action, {
        method: "POST",
        body: dados,
        redirect: "follow",
        headers: {
          ...(ctx.cookie ? { cookie: ctx.cookie } : {}),
          "user-agent": "project-scan/0.1 (teste autorizado)",
        },
      })
      status = resposta.status
      corpo = (await resposta.text()).slice(0, 50_000)
    } catch {
      continue
    }

    realizados += 1
    const aceito = status < 400 && (corpo.includes(nome) || /success|uploaded|enviado|upload/i.test(corpo))
    if (!aceito) continue

    const evidencia = [
      `POST ${form.action} (multipart)`,
      `arquivo: ${nome} (text/plain, ${conteudo.length} bytes)`,
      `HTTP ${status}`,
      `resposta menciona o arquivo/sucesso: ${corpo.includes(nome) ? "sim" : "não"}`,
    ].join("\n")

    const findingId = await gravarFinding(ctx, {
      title: `Upload aceito sem validação visível em ${form.action}`,
      severity: "LOW",
      tool: "upload",
      cwe: "CWE-434",
      url: form.action,
      asset: ctx.alvo,
      description:
        "O formulário aceitou um arquivo .txt arbitrário e respondeu com sucesso. Sem validação de tipo/conteúdo, um atacante pode tentar extensões executáveis.",
      evidence: evidencia,
      reproduction: montarReproducao([
        `Autentique-se na conta de teste e abra ${form.pagina}.`,
        `Envie um arquivo .txt pequeno pelo campo ${form.arquivo}.`,
        `Confirme que o servidor aceita o arquivo e, se houver link, que ele é servido.`,
        "Não envie executáveis nem webshell; teste apenas a aceitação do tipo.",
      ]),
      remediation:
        "Valide extensão, tipo MIME e conteúdo; renomeie o arquivo no servidor; guarde fora da raiz web e sirva com Content-Disposition.",
      raw: { action: form.action, arquivo: nome, status },
    })

    if (findingId) ctx.stats.achados += 1
  if (findingId) await registrarEvidence(scanId, "HTTP", evidencia, findingId)
    break
  }

  await registrarCoverage(
    scanId,
    "upload",
    realizados > 0 ? "tested" : "clean",
    `${realizados} upload(s) de teste .txt realizado(s) com autorização de exploração.`
  )
}

