import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { checarCancelamento } from "../../cancel"
import { requisitar } from "../../http"
import type { Contexto } from "../contexto"
import { urlEmEscopo } from "../util"

export type Bundles = {
  dir: string
  /** nome do arquivo local → URL de origem (para citar no achado). */
  origem: Map<string, string>
}

const MAX_BUNDLES = 25
const MAX_BYTES = 2_000_000
const cache = new WeakMap<Contexto, Promise<Bundles | null>>()

/**
 * Baixa os .js em escopo uma única vez por scan para as ferramentas de
 * análise estática (retire, trufflehog, gitleaks, semgrep). Só GET.
 */
export function baixarBundles(ctx: Contexto): Promise<Bundles | null> {
  const existente = cache.get(ctx)
  if (existente) return existente
  const tarefa = baixar(ctx)
  cache.set(ctx, tarefa)
  return tarefa
}

async function baixar(ctx: Contexto): Promise<Bundles | null> {
  if (ctx.egress !== "direct") return null

  const scripts = [...ctx.urls]
    .filter((url) => /\.js(\?|$)/i.test(url) && urlEmEscopo(url, ctx))
    .slice(0, MAX_BUNDLES)
  if (scripts.length === 0) return null

  const dir = join(ctx.diretorio, "bundles")
  await mkdir(dir, { recursive: true })
  const origem = new Map<string, string>()

  for (const [indice, url] of scripts.entries()) {
    await checarCancelamento(ctx.scanId)
    const resposta = await requisitar(url, {
      timeoutMs: 10_000,
      maxBytes: MAX_BYTES,
      validarUrl: (destino) => urlEmEscopo(destino, ctx),
    })
    if (!resposta || resposta.status >= 400 || !resposta.body) continue

    const nome = `${String(indice).padStart(2, "0")}.js`
    await writeFile(join(dir, nome), resposta.body, "utf8")
    origem.set(nome, url)
  }

  return origem.size > 0 ? { dir, origem } : null
}

/** Converte caminho local reportado pela ferramenta na URL do bundle. */
export function urlDoArquivo(bundles: Bundles, caminho: string): string {
  const nome = caminho.split(/[\\/]/).pop() ?? caminho
  return bundles.origem.get(nome) ?? caminho
}

/** Mascara segredo: nunca grava o valor completo em achado/evidência. */
export function mascarar(valor: string): string {
  const limpo = valor.trim()
  if (limpo.length <= 8) return "****"
  return `${limpo.slice(0, 4)}…${limpo.slice(-2)} (${limpo.length} caracteres)`
}
