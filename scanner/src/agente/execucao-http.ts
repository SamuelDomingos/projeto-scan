import {
  detectarWaf,
  backoffMs,
  analisarComportamento,
  registrarErroHttp,
  requisitar,
} from "../http"
import type { Contexto } from "../pipeline"
import {
  type AcaoHttp,
  type EstadoAgente,
  OBSERVACAO_MAX,
  absorverCookies,
} from "./tipos"
import { validarHttp } from "./validacao"

export async function executarHttp(
  ctx: Contexto,
  acao: AcaoHttp,
  estado: EstadoAgente
): Promise<string> {
  const validacao = validarHttp(ctx, acao, estado)
  if ("erro" in validacao) return `ERRO: ${validacao.erro}`

  const assinatura = `${validacao.requisicao?.method ?? "GET"} ${validacao.url} ${validacao.requisicao?.body ?? ""}`.slice(0, 400)
  if (estado.requisicoesExecutadas.has(assinatura)) {
    return "ERRO: requisição já executada nesta rodada (mesmo método+url+corpo). Escolha outro alvo/parâmetro."
  }
  estado.requisicoesExecutadas.add(assinatura)

  // Evasão ativa: jitter entre requisições (exceto login, que precisa ser rápido).
  const ehLogin = !!validacao.contaLogin && validacao.requisicao?.method === "POST"
  if (!ehLogin) {
    await new Promise((resolve) => setTimeout(resolve, 250 + Math.floor(Math.random() * 500)))
  }

  let resposta = await requisitar(validacao.url, {
    ...validacao.requisicao,
    jitter: !ehLogin,
  })
  if (!resposta) return "ERRO: sem resposta (timeout ou destino recusou)."

  if (resposta.status === 401 && ctx.relogin) {
    try { await ctx.relogin() } catch { /* segue com a resposta original */ }
    const nova = await requisitar(validacao.url, {
      ...validacao.requisicao,
      jitter: true,
    })
    if (nova) { resposta = nova; absorverCookies(estado, nova.setCookie) }
  }

  // 1) Detecção por padrão (corpo/header/status).
  const bloqueio = detectarWaf(resposta)

  // 2) Detecção comportamental: mesmo status/tamanho em URLs diferentes.
  estado.historicoComportamento.push({ status: resposta.status, tamanho: resposta.body.length, url: validacao.url })
  if (estado.historicoComportamento.length > 12) estado.historicoComportamento.shift()
  const sinal = analisarComportamento(estado.historicoComportamento)

  if (bloqueio.bloqueado || sinal.suspeito) {
    estado.wafConsecutivos += 1
    registrarErroHttp()
    const espera = Math.min(backoffMs(estado.wafConsecutivos), 8000)
    await new Promise((resolve) => setTimeout(resolve, espera))
    const observacao = [
      `HTTP ${resposta.status} ${bloqueio.bloqueado ? "WAF/" + bloqueio.tipo : "comportamento"}`,
      sinal.motivo ? `Sinal: ${sinal.motivo}` : null,
      `bloqueio consecutivo #${estado.wafConsecutivos}; backoff ${espera}ms`,
      `tamanho: ${resposta.body.length} bytes`,
      `corpo(início): ${resposta.body.replace(/\s+/g, " ").slice(0, 400)}`,
    ].filter(Boolean).join("\n")
    if (estado.wafConsecutivos >= 3) {
      estado.historico.push("WAF: 3 bloqueios consecutivos — considere mudar rota/host/egress ou aguardar maior backoff.")
    }
    return observacao.slice(0, OBSERVACAO_MAX)
  }
  estado.wafConsecutivos = 0

  if (ehLogin) {
    estado.postLogin += 1
  }
  absorverCookies(estado, resposta.setCookie)

  const assinaturaResposta = `${resposta.status}:${resposta.body.length}:${resposta.body.slice(0, 64)}`
  estado.respostasRecentes.push(assinaturaResposta)
  if (estado.respostasRecentes.length > 6) estado.respostasRecentes.shift()
  const repetidas = estado.respostasRecentes.filter((item) => item === assinaturaResposta).length
  const avisoEstatico =
    repetidas >= 3
      ? "AVISO: 3+ respostas idênticas — provável WAF/página estática; mude alvo/parâmetro."
      : null

  const corpoEnviado =
    validacao.requisicao?.method === "POST" ? validacao.requisicao.body ?? undefined : undefined
  const linhas = [
    `HTTP ${resposta.status}`,
    resposta.location ? `location: ${resposta.location}` : null,
    resposta.setCookie.length > 0
      ? `set-cookie: ${resposta.setCookie.map((item) => item.split("=")[0]).join(", ")}`
      : null,
    `tamanho: ${resposta.body.length} bytes`,
    avisoEstatico,
    ...ecosDaResposta(resposta.body, validacao.url, corpoEnviado),
    `corpo(início): ${resposta.body.replace(/\s+/g, " ").slice(0, 1_200)}`,
  ].filter(Boolean)

  return linhas.join("\n").slice(0, OBSERVACAO_MAX)
}

function valoresTestados(url: string, corpo?: string): Array<{ nome: string; valor: string }> {
  const out: Array<{ nome: string; valor: string }> = []
  try {
    const u = new URL(url)
    for (const [nome, valor] of u.searchParams) out.push({ nome, valor })
  } catch {}
  if (corpo) {
    for (const par of corpo.split("&")) {
      const [nome, valor] = par.split("=")
      if (nome) out.push({ nome, valor: valor ?? "" })
    }
  }
  return out
}

function ecosDaResposta(texto: string, url: string, corpo?: string): string[] {
  const linhas: string[] = []
  for (const { nome, valor } of valoresTestados(url, corpo)) {
    const cru = texto.includes(valor)
    const alvo = cru ? valor : encodeURIComponent(valor)
    const indice = texto.indexOf(alvo)
    if (indice < 0) continue
    const janela = texto
      .slice(Math.max(0, indice - 80), indice + 160)
      .replace(/\s+/g, " ")
    const semEscape = cru && /[<>"']/.test(valor)
    linhas.push(
      `eco do parâmetro "${nome}": "${valor.slice(0, 60)}" refletiu no corpo` +
        (semEscape ? " SEM escape (HTML/atributo executável)" : " (verifique o escape)") +
        ` ...${janela}...`
    )
    if (linhas.length >= 3) break
  }
  return linhas
}
