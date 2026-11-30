import type { Contexto } from "../contexto"

/** Projeto Supabase detectado no bundle (base para RLS/PostgREST). */
export function temSupabaseNoBundle(corpo: string, script: string): boolean {
  return /supabase|rest\/v1/i.test(corpo) || /supabase/i.test(script)
}

/**
 * Anotações do bundle sobre Supabase e arquivos comerciais:
 * tabelas citadas, projetos+chaves públicas, arquivos pagos e endpoints de
 * checkout. Ordem preservada: tabelas → projetos → pagos → pagamento
 * (o endpoint de pagamento depende do projeto anotado antes).
 */
export function anotarBundleSupabase(
  ctx: Contexto,
  corpo: string,
  script: string
): void {
  // Nomes de tabela citados no bundle: auditoria funciona sem OpenAPI.
  for (const achado of corpo.matchAll(
    /\.from\(\s*["'`]([a-z0-9_]{2,60})["'`]/gi
  )) {
    const tabela = achado[1]
    if (tabela && !ctx.supabaseTabelas.includes(tabela)) {
      ctx.supabaseTabelas.push(tabela)
    }
  }
  for (const achado of corpo.matchAll(/\/rest\/v1\/([a-z0-9_]{2,60})/gi)) {
    const tabela = achado[1]
    if (tabela && !ctx.supabaseTabelas.includes(tabela)) {
      ctx.supabaseTabelas.push(tabela)
    }
  }
  if (ctx.supabaseTabelas.length > 40) {
    ctx.supabaseTabelas = ctx.supabaseTabelas.slice(0, 40)
  }

  const temSupabase = temSupabaseNoBundle(corpo, script)

  // Projeto Supabase + chave pública: base para auditoria de RLS/PostgREST.
  if (temSupabase) {
    const projetos = new Set<string>()
    for (const achado of corpo.matchAll(
      /https:\/\/([a-z0-9]{20})\.supabase\.co/gi
    )) {
      projetos.add(`https://${achado[1]}.supabase.co`)
    }
    const chaves = new Set<string>()
    for (const achado of corpo.matchAll(
      /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g
    )) {
      chaves.add(achado[0])
    }
    for (const achado of corpo.matchAll(
      /sb_publishable_[A-Za-z0-9_-]{10,}/g
    )) {
      chaves.add(achado[0])
    }

    for (const url of projetos) {
      for (const chave of chaves) {
        const jaTem = ctx.supabaseAlvos.some(
          (alvo) => alvo.url === url && alvo.chave === chave
        )
        if (!jaTem && ctx.supabaseAlvos.length < 3) {
          ctx.supabaseAlvos.push({ url, chave })
        }
      }
    }
  }

  // Arquivos pagos e endpoints de checkout citados no bundle.
  for (const achado of corpo.matchAll(
    /https?:\/\/[^\s"'`<>]+\.(?:pdf|zip|epub|mp4|mov)(?:\?[^\s"'`<>]*)?/gi
  )) {
    const arquivo = achado[0]
    if (
      arquivo &&
      !ctx.arquivosPagos.includes(arquivo) &&
      ctx.arquivosPagos.length < 15
    ) {
      ctx.arquivosPagos.push(arquivo)
    }
  }

  const baseSupabase = ctx.supabaseAlvos[0]?.url
  if (baseSupabase) {
    for (const achado of corpo.matchAll(
      /functions\/v1\/([a-z0-9-]{3,60})/gi
    )) {
      const nome = achado[1]?.toLowerCase() ?? ""
      if (!/(pay|checkout|coupon|cupom|order|pedido|cart)/i.test(nome)) continue
      const url = `${baseSupabase}/functions/v1/${nome}`
      if (
        !ctx.endpointsPagamento.includes(url) &&
        ctx.endpointsPagamento.length < 6
      ) {
        ctx.endpointsPagamento.push(url)
      }
    }
  }
}
