/**
 * Auditoria Supabase/PostgREST com a chave pública do próprio site.
 *
 * A chave anon/publishable está no bundle por design; o risco real é RLS/GRANT.
 * Esta etapa (só em aggressive + authorizationExploit) lê no máximo 1 linha por
 * tabela para provar exposição e lista buckets públicos. Nada de escrita.
 */
import { gravarFinding } from "../ai-steps"
import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage, registrarEvidence } from "../graph"
import { requisitar } from "../http"
import { montarReproducao } from "../repro"
import type { Contexto } from "../pipeline"
import { autorizado } from "./comum"

const TIMEOUT = 12_000
const MAX_TABELAS = 30
const MAX_ALVOS = 2
const MAX_ACHADOS = 8

/** Tabela que, se legível, expõe dado pago/cliente/credencial. */
const TABELA_SENSIVEL =
  /download|pdf|paid|order|pedido|customer|cliente|payment|pay|coupon|cupom|cashback|loyalty|token|secret|user|admin|email|address|phone/i

/** Bucket cujo nome sugere conteúdo pago. */
const BUCKET_SENSIVEL = /guide|guia|pdf|download|paid|private|privado|conteudo|page/i

type AlvoSupabase = { url: string; chave: string }

function decodificarJwt(chave: string): Record<string, unknown> | null {
  if (!chave.startsWith("eyJ")) return null
  const partes = chave.split(".")
  if (partes.length < 2) return null
  try {
    const base64 = (partes[1] ?? "").replace(/-/g, "+").replace(/_/g, "/")
    const json = Buffer.from(base64, "base64").toString("utf8")
    return JSON.parse(json) as Record<string, unknown>
  } catch {
    return null
  }
}

/** Só usa chave pública (anon/publishable). Nunca usa service_role. */
function chavePublica(chave: string): boolean {
  if (chave.startsWith("sb_publishable_")) return true
  const payload = decodificarJwt(chave)
  return payload?.role === "anon"
}

function contarLinhas(contentRange: string | undefined, corpo: string): number {
  const faixa = /\/\s*(\d+)\s*$/.exec(contentRange ?? "")
  if (faixa) return Number(faixa[1])
  try {
    const json = JSON.parse(corpo) as unknown
    return Array.isArray(json) ? json.length : 0
  } catch {
    return 0
  }
}

export async function checarSupabase(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!autorizado(ctx)) {
    await registrarCoverage(
      scanId,
      "supabase",
      "skipped",
      "exige intensity=aggressive + authorizationExploit"
    )
    return
  }
  if (ctx.egress !== "direct") {
    await registrarCoverage(scanId, "supabase", "skipped", "egress não direct")
    return
  }

  const alvos: AlvoSupabase[] = ctx.supabaseAlvos
    .filter((alvo) => chavePublica(alvo.chave))
    .slice(0, MAX_ALVOS)

  if (alvos.length === 0) {
    await registrarCoverage(
      scanId,
      "supabase",
      "skipped",
      "nenhum projeto Supabase/chave pública extraído do bundle"
    )
    return
  }

  await emitirEvento(scanId, {
    type: "step.started",
    step: "supabase",
    message: `Auditando ${alvos.length} projeto(s) Supabase com a chave pública do site (RLS/GRANT)…`,
  })

  let achados = 0

  for (const alvo of alvos) {
    await checarCancelamento(scanId)

    const cabecalhos = {
      apikey: alvo.chave,
      authorization: `Bearer ${alvo.chave}`,
      accept: "application/json",
    }

    // 1) Catálogo PostgREST (OpenAPI) → nomes das tabelas.
    const raiz = await requisitar(`${alvo.url}/rest/v1/`, {
      headers: cabecalhos,
      timeoutMs: TIMEOUT,
      maxBytes: 400_000,
    })

    const tabelas = new Set<string>()
    // Catálogo do bundle primeiro: funciona mesmo com OpenAPI desligado.
    for (const tabela of ctx.supabaseTabelas) tabelas.add(tabela)

    if (raiz && raiz.status < 400) {
      try {
        const spec = JSON.parse(raiz.body) as {
          definitions?: Record<string, unknown>
        }
        for (const nome of Object.keys(spec.definitions ?? {})) {
          if (/^[a-z0-9_]{2,60}$/i.test(nome)) tabelas.add(nome)
        }
      } catch {
        // Sem OpenAPI: segue com os nomes extraídos do bundle.
      }
    }

    if (tabelas.size === 0) {
      await registrarCoverage(
        scanId,
        "supabase",
        "clean",
        `PostgREST de ${new URL(alvo.url).host} não expôs catálogo nem tabelas no bundle.`
      )
      continue
    }

    for (const tabela of [...tabelas].slice(0, MAX_TABELAS)) {
      if (achados >= MAX_ACHADOS) break
      await checarCancelamento(scanId)

      const url = `${alvo.url}/rest/v1/${tabela}?select=*&limit=1`
      const resposta = await requisitar(url, {
        headers: { ...cabecalhos, prefer: "count=exact" },
        timeoutMs: TIMEOUT,
        maxBytes: 200_000,
      })
      if (!resposta || resposta.status >= 400) continue

      const linhas = contarLinhas(resposta.headers["content-range"], resposta.body)
      if (linhas <= 0) continue

      // Link de arquivo pago dentro da linha (pdf/zip/epub) vira candidato do paywall.
      try {
        const texto = JSON.stringify(JSON.parse(resposta.body))
        for (const achado of texto.matchAll(
          /https?:\/\/[^\s"'<>\\]+?\.(?:pdf|zip|epub|mp4|mov)(?:\?[^\s"'<>\\]*)?/gi
        )) {
          const arquivo = achado[0].replace(/\\\//g, "/")
          if (
            arquivo &&
            !ctx.arquivosPagos.includes(arquivo) &&
            ctx.arquivosPagos.length < 15
          ) {
            ctx.arquivosPagos.push(arquivo)
          }
        }
      } catch {
        // Linha sem JSON parseável: sem candidatos de arquivo.
      }

      const sensivel = TABELA_SENSIVEL.test(tabela)
      const config = /settings|config|feature|layout|banner|menu|theme|page/i.test(tabela)
      const critica = /download|pdf|paid|payment|pay_|service_role/i.test(tabela)
      const severidade = config
        ? "LOW"
        : critica
          ? "CRITICAL"
          : sensivel
            ? "HIGH"
            : "MEDIUM"

      const evidencia = [
        `GET ${url}`,
        `apikey: [chave pública do bundle, ${alvo.chave.length} chars]`,
        `HTTP ${resposta.status}`,
        `linhas visíveis para anon: ${linhas}`,
        `trecho: ${resposta.body.replace(/\s+/g, " ").slice(0, 400)}`,
      ].join("\n")

      const findingId = await gravarFinding(ctx, {
        title: `Supabase: tabela "${tabela}" legível com chave pública (${linhas} linha(s))`,
        severity: severidade,
        tool: "supabase",
        cwe: "CWE-284",
        url: `${alvo.url}/rest/v1/${tabela}`,
        asset: new URL(alvo.url).hostname,
        description: `A chave anon/publishable do site (pública, extraída do bundle) consegue SELECT em "${tabela}". A RLS/GRANT permitiu leitura de linha(s) para anon.`,
        evidence: evidencia,
        reproduction: montarReproducao([
          `Extraia a chave pública do bundle de ${ctx.alvo}.`,
          `Envie GET ${url} com headers apikey e Authorization: Bearer <chave>.`,
          `Confirme HTTP 200 e Content-Range com linhas (anon lendo ${tabela}).`,
          "Use apenas leitura limit=1 e pare aqui; não altere dados.",
        ]),
        remediation:
          "Ative RLS e uma policy restritiva por tabela; revogue SELECT de anon no que não é vitrine pública; guarde PDFs em Storage privado com URL assinada.",
        raw: { tabela, linhas, projeto: alvo.url },
      })

      if (findingId) ctx.stats.achados += 1
  if (findingId) {
        await registrarEvidence(scanId, "HTTP", evidencia.slice(0, 8_000), findingId)
        achados += 1
      }
    }

    // 2) Buckets públicos do Storage.
    const buckets = await requisitar(`${alvo.url}/storage/v1/bucket`, {
      headers: cabecalhos,
      timeoutMs: TIMEOUT,
      maxBytes: 200_000,
    })

    if (buckets && buckets.status < 400) {
      try {
        const lista = JSON.parse(buckets.body) as { name?: string; public?: boolean }[]
        for (const bucket of lista) {
          if (!bucket?.name || bucket.public !== true) continue
          if (achados >= MAX_ACHADOS) break

          const sensivel = BUCKET_SENSIVEL.test(bucket.name)
          const evidencia = [
            `GET ${alvo.url}/storage/v1/bucket`,
            `bucket público: ${bucket.name}`,
            `HTTP ${buckets.status}`,
          ].join("\n")

          const findingId = await gravarFinding(ctx, {
            title: `Supabase Storage: bucket público "${bucket.name}"`,
            severity: sensivel ? "HIGH" : "MEDIUM",
            tool: "supabase",
            cwe: "CWE-284",
            url: `${alvo.url}/storage/v1/object/public/${bucket.name}`,
            asset: new URL(alvo.url).hostname,
            description: `O bucket "${bucket.name}" está marcado como público. Qualquer pessoa com a URL lê o objeto sem autenticação; se for conteúdo pago, o catálogo inteiro é enumerável.`,
            evidence: evidencia,
            reproduction: montarReproducao([
              `Liste buckets: GET ${alvo.url}/storage/v1/bucket com a chave pública.`,
              `Confirme "public": true no bucket "${bucket.name}".`,
              `Tente acessar ${alvo.url}/storage/v1/object/public/${bucket.name}/<arquivo> sem sessão.`,
              "Pare na prova; não baixe conteúdo pago.",
            ]),
            remediation:
              "Deixe o bucket privado e sirva arquivos com URL assinada de curta duração, após validar a compra no servidor.",
            raw: { bucket: bucket.name },
          })

          if (findingId) ctx.stats.achados += 1
  if (findingId) {
            await registrarEvidence(scanId, "HTTP", evidencia, findingId)
            achados += 1
          }
        }
      } catch {
        // Resposta sem JSON: sem buckets.
      }
    }
  }

  await registrarCoverage(
    scanId,
    "supabase",
    achados > 0 ? "tested" : "clean",
    `${alvos.length} projeto(s) auditado(s); ${achados} exposição(ões) de tabela/bucket para a chave pública.`
  )

  await emitirEvento(scanId, {
    type: achados > 0 ? "step.completed" : "step.info",
    step: "supabase",
    message: `Supabase/RLS: ${achados} exposição(ões) encontrada(s) para a chave pública.`,
    severity: achados > 0 ? "error" : undefined,
  })
}
