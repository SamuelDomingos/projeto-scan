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
// IDOR / autorização entre contas
// ---------------------------------------------------------------------------

export function similaridade(a: string, b: string): number {
  const tamanho = Math.max(a.length, b.length)
  if (tamanho === 0) return 1
  return Math.min(a.length, b.length) / tamanho
}

export async function checarIdor(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!ctx.cookie || !ctx.cookie2) {
    await registrarCoverage(
      scanId,
      "idor",
      "skipped",
      "exige segunda conta de teste (IDOR/autorização)"
    )
    return
  }

  const candidatos = [...ctx.urlsComParametros]
    .filter((url) => urlEmEscopo(url, ctx))
    .filter((url) => {
      try {
        return [...new URL(url).searchParams.entries()].some(
          ([nome, valor]) =>
            NOME_OBJETO.test(nome) && PARAMETRO_OBJETO.test(valor)
        )
      } catch {
        return false
      }
    })
    .slice(0, MAX_ALVOS_IDOR)

  if (candidatos.length === 0) {
    await registrarCoverage(scanId, "idor", "skipped", "nenhuma URL com identificador de objeto")
    return
  }

  let testados = 0
  let suspeitos = 0

  for (const url of candidatos) {
    await checarCancelamento(scanId)
    testados += 1

    const [principal, secundaria] = await Promise.all([
      requisitar(url, { headers: { cookie: ctx.cookie }, timeoutMs: TIMEOUT }),
      requisitar(url, { headers: { cookie: ctx.cookie2 }, timeoutMs: TIMEOUT }),
    ])

    if (!principal || !secundaria) continue
    if (principal.status >= 400 || secundaria.status >= 400) continue
    if (similaridade(principal.body, secundaria.body) < 0.75) continue
    if (MARCADOR_NEGADO.test(secundaria.body.slice(0, 3_000))) continue
    if (/type\s*=\s*["']?password/i.test(secundaria.body)) continue

    // Só vale quando a resposta parece dado de objeto (não página de ferramenta
    // nem formulário vazio): evita marcar página estática como IDOR.
    const pareceObjeto =
      SINAL_DE_DADOS.test(secundaria.body.slice(0, 20_000)) &&
      /<table|"id"\s*:|"email"\s*:|"name"\s*:|<tr|<li/i.test(
        secundaria.body.slice(0, 20_000)
      )
    if (!pareceObjeto) continue

    suspeitos += 1
    const evidencia = [
      `GET ${url}`,
      `conta principal: HTTP ${principal.status}, ${principal.body.length} bytes`,
      `segunda conta:    HTTP ${secundaria.status}, ${secundaria.body.length} bytes`,
      "As duas contas receberam conteúdo equivalente para o mesmo objeto.",
    ].join("\n")

    const findingId = await gravarFinding(ctx, {
      title: `Possível IDOR em ${url}`,
      severity: "MEDIUM",
      tool: "idor",
      cwe: "CWE-639",
      url,
      asset: ctx.alvo,
      description:
        "A segunda conta de teste (menor privilégio) obteve resposta equivalente à da conta principal para o mesmo identificador de objeto. Indica ausência de verificação de propriedade/autorização.",
      evidence: evidencia,
      reproduction: montarReproducao([
        `Autentique-se com a conta principal e acesse ${url}; salve a resposta.`,
        "Em outra sessão, autentique-se com a segunda conta e acesse a mesma URL.",
        "Se o conteúdo sensível for o mesmo, a autorização não é verificada por objeto.",
        "Use apenas contas de teste autorizadas e não altere os dados.",
      ]),
      remediation:
        "Verifique a propriedade do objeto no servidor para cada requisição, não confie no id enviado pelo cliente e registre tentativas negadas.",
      raw: { url, bytesPrincipal: principal.body.length, bytesSecundaria: secundaria.body.length },
    })

    if (findingId) ctx.stats.achados += 1
  if (findingId) {
      await registrarEvidence(scanId, "HTTP", evidencia.slice(0, 8_000), findingId)
    }
  }

  await registrarCoverage(
    scanId,
    "idor",
    suspeitos > 0 ? "tested" : "clean",
    `${testados} objeto(s) comparado(s) entre duas contas; ${suspeitos} com resposta equivalente.`
  )
}

