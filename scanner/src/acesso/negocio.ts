/**
 * Lógica de negócio — prova sem cobrança e sem baixar produto.
 *
 *  1. Paywall: arquivos pagos citados no bundle/HTML (pdf/zip/epub/vídeo) são
 *     consultados com `Range: bytes=0-0` e SEM sessão. Se respondem conteúdo,
 *     o material pago está aberto.
 *  2. Preço: só com `authorizationBusinessLogic`. Envia pedido de teste com
 *     item/preço inválidos e verifica se o servidor recusa (price_mismatch) ou
 *     cria a ordem. Nunca conclui pagamento nem usa item real.
 */
import { gravarFinding } from "../ai-steps"
import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage, registrarEvidence } from "../graph"
import { requisitar } from "../http"
import { montarReproducao } from "../repro"
import type { Contexto } from "../pipeline"
import { TIMEOUT, autorizado } from "./comum"

const EXT_PAGO = /\.(pdf|zip|epub|mp4|mov)(\?|$)/i
const CONTEUDO_PAGO = /pdf|zip|octet-stream|epub|video/i
const NOME_PAGO = /pdf|zip|epub|guia|guide|jogo|material|download|caso|capitulo/i
const SINAL_DE_ORDEM = /approve_url|checkoutnow|pending_order|order_id|orderId|"token"|init_point/i
const SINAL_DE_RECUSA = /invalid|price_mismatch|physical_item_not_allowed|validation|bad_request|error/i

const MAX_ARQUIVOS = 12
const MAX_ENDPOINTS = 2

async function checarPaywall(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  const candidatos = [
    ...new Set([
      ...ctx.arquivosPagos,
      ...[...ctx.urls].filter((url) => EXT_PAGO.test(url)),
    ]),
  ]
    .filter((url) => NOME_PAGO.test(url))
    .slice(0, MAX_ARQUIVOS)

  if (candidatos.length === 0) {
    await registrarCoverage(scanId, "paywall", "skipped", "nenhum arquivo pago citado no bundle/HTML")
    return
  }

  let abertos = 0

  for (const url of candidatos) {
    await checarCancelamento(scanId)

    const resposta = await requisitar(url, {
      headers: { range: "bytes=0-0" },
      timeoutMs: TIMEOUT,
      maxBytes: 4_000,
      seguirRedirect: true,
    })
    if (!resposta) continue
    if (resposta.status !== 200 && resposta.status !== 206) continue

    const tipo = (resposta.headers["content-type"] ?? "").toLowerCase()
    if (!CONTEUDO_PAGO.test(tipo)) continue

    abertos += 1
    const tamanho =
      resposta.headers["content-range"] ??
      resposta.headers["content-length"] ??
      "desconhecido"

    const evidencia = [
      `GET ${url}`,
      "Range: bytes=0-0 (sem sessão, sem compra)",
      `HTTP ${resposta.status}`,
      `content-type: ${tipo || "?"}`,
      `tamanho/faixa: ${tamanho}`,
    ].join("\n")

    const findingId = await gravarFinding(ctx, {
      title: `Conteúdo pago acessível sem compra: ${new URL(url).pathname.split("/").pop() ?? url}`,
      severity: "HIGH",
      tool: "negocio",
      cwe: "CWE-284",
      url,
      asset: new URL(url).hostname,
      description:
        "Arquivo de conteúdo pago (PDF/ZIP/vídeo) responde a requisição anônima. O gate de compra está só no front/tema; a origem/CDN entrega o arquivo para qualquer visitante.",
      evidence: evidencia,
      reproduction: montarReproducao([
        `Faça GET ${url} com header "Range: bytes=0-0" e SEM cookie de sessão.`,
        `Confirme HTTP ${resposta.status} e content-type ${tipo}.`,
        "A prova é o cabeçalho; não baixe o arquivo inteiro.",
        "Se o link vier do CDN, re-upar com nome novo invalida a URL antiga.",
      ]),
      remediation:
        "Sirva o arquivo por endpoint autenticado (valida compra na hora) ou URL assinada de curta duração; não publique o link direto no bundle/HTML.",
      raw: { url, status: resposta.status, tipo },
    })

    if (findingId) {
      ctx.stats.achados += 1
      await registrarEvidence(scanId, "HTTP", evidencia, findingId)
    }

    if (abertos >= 4) break
  }

  await registrarCoverage(
    scanId,
    "paywall",
    abertos > 0 ? "tested" : "clean",
    `${candidatos.length} arquivo(s) pago(s) consultado(s) sem sessão; ${abertos} acessível(is).`
  )
}

async function checarPreco(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!autorizado(ctx) || !ctx.scan.authorizationBusinessLogic) {
    await registrarCoverage(
      scanId,
      "price-integrity",
      "skipped",
      "exige autorização explícita de lógica de negócio"
    )
    return
  }

  const endpoints = ctx.endpointsPagamento.slice(0, MAX_ENDPOINTS)
  if (endpoints.length === 0) {
    await registrarCoverage(
      scanId,
      "price-integrity",
      "skipped",
      "nenhum endpoint de checkout/pagamento citado no bundle"
    )
    return
  }

  const chave = ctx.supabaseAlvos[0]?.chave
  let vulneraveis = 0

  for (const url of endpoints) {
    await checarCancelamento(scanId)

    const corpoTeste = JSON.stringify({
      variant_id: "pscan-invalid-000",
      product_id: "pscan-invalid-000",
      items: [],
      total_cents: 1,
      subtotal_cents: 1,
      discount_cents: 0,
      payment_method: "paypal",
    })

    const resposta = await requisitar(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(chave ? { apikey: chave, authorization: `Bearer ${chave}` } : {}),
      },
      body: corpoTeste,
      timeoutMs: TIMEOUT,
      maxBytes: 20_000,
    })
    if (!resposta) continue

    const criouOrdem =
      resposta.status >= 200 &&
      resposta.status < 300 &&
      SINAL_DE_ORDEM.test(resposta.body) &&
      !SINAL_DE_RECUSA.test(resposta.body)

    await registrarCoverage(
      scanId,
      "price-integrity",
      criouOrdem ? "tested" : "clean",
      criouOrdem
        ? `Checkout aceitou item inválido/preço forjado em ${url}.`
        : `Checkout recusou/item inválido em ${url} (HTTP ${resposta.status}).`
    )

    if (!criouOrdem) continue

    vulneraveis += 1
    const evidencia = [
      `POST ${url}`,
      "payload: item inexistente + total_cents=1 (sem item real, sem pagamento)",
      `HTTP ${resposta.status}`,
      `resposta: ${resposta.body.replace(/\s+/g, " ").slice(0, 500)}`,
    ].join("\n")

    const findingId = await gravarFinding(ctx, {
      title: `Checkout aceita item/preço inválido em ${url}`,
      severity: "HIGH",
      tool: "negocio",
      cwe: "CWE-472",
      url,
      asset: new URL(url).hostname,
      description:
        "O servidor criou ordem de pagamento para um item inexistente com total forjado. Preço/identificador não são recalculados a partir do catálogo no servidor.",
      evidence: evidencia,
      reproduction: montarReproducao([
        `POST ${url} com JSON {"variant_id":"pscan-invalid-000","total_cents":1,"subtotal_cents":1,"discount_cents":0}.`,
        "Se a resposta trouxer approve_url/order/token, a ordem foi criada sem validar item/preço.",
        "Não finalize o pagamento; a criação da ordem é a prova.",
        "Controle: repita com o preço real e confirme que também aceita.",
      ]),
      remediation:
        "Ignorar total/product_id do cliente, buscar cada variant_id no catálogo, recalcular subtotal/desconto/frete no servidor e recusar divergência com price_mismatch.",
      raw: { url, status: resposta.status, payload: corpoTeste },
    })

    if (findingId) {
      ctx.stats.achados += 1
      await registrarEvidence(scanId, "HTTP", evidencia, findingId)
    }
  }

  await emitirEvento(scanId, {
    type: vulneraveis > 0 ? "step.completed" : "step.info",
    step: "negocio",
    message: `Lógica de preço: ${vulneraveis} checkout(s) aceitaram payload inválido.`,
    severity: vulneraveis > 0 ? "error" : undefined,
  })
}

export async function checarNegocio(ctx: Contexto): Promise<void> {
  await checarPaywall(ctx)
  await checarPreco(ctx)
}
