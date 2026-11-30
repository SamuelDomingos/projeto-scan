import { upsertAsset } from "../../graph"
import { urlEmEscopo } from "../../guard"
import type { Contexto } from "../contexto"

/** Bundle minificado costuma escapar barras/aspas: normaliza antes do regex. */
export function desescapar(texto: string): string {
  return texto
    .replace(/\\u002[fF]/g, "/")
    .replace(/\\\//g, "/")
    .replace(/\\u003[dD]/g, "=")
    .replace(/\\u0026/g, "&")
    .replace(/\\"/g, '"')
}

/**
 * Três passadas sobre o bundle: rota com query, caminho absoluto sem aspas
 * (bundle concatenado) e URL absoluta (CDN/Supabase em outro host).
 * Alimenta `encontrados` (compartilhado entre scripts) e o grafo de ativos.
 */
export async function extrairEndpointsBundle(
  ctx: Contexto,
  script: string,
  corpo: string,
  encontrados: Set<string>
): Promise<void> {
  const scanId = ctx.scanId
  const padrao =
    /["'`](\/(?:rest|api|v\d)[A-Za-z0-9_\-/.${}]*)(?:\?([^"'`]*))?/g
  const padraoSolto = /\b(\/(?:rest|api)\/[A-Za-z0-9_\-/.$%{}]{2,80})/g
  const padraoAbsoluto = /https?:\/\/[A-Za-z0-9.-]+\/(?:rest|api|v\d)[^\s"'`<>\\]*/g

  const registrar = async (bruto: string, origem: string): Promise<void> => {
    const caminho = bruto.replace(/\$\{[^}]*\}/g, "").trim()
    if (!caminho || caminho.length > 150) return

    let url: URL
    try {
      url = new URL(caminho, new URL(origem).origin)
    } catch {
      return
    }

    // Rotas de busca sem parâmetro conhecido ganham query para o DAST.
    if (/search|products|query|filter/i.test(url.pathname) && [...url.searchParams.keys()].length === 0) {
      url.searchParams.set("q", "test")
    }

    const destino = url.toString()
    if (!urlEmEscopo(destino, ctx) || encontrados.has(destino)) return

    encontrados.add(destino)
    ctx.urls.add(destino)
    if ([...url.searchParams.keys()].length > 0) ctx.urlsComParametros.add(destino)
    await upsertAsset(scanId, "URL", destino, null, { fonte: "js" })
  }

  const registrarAbsoluta = async (bruta: string): Promise<void> => {
    try {
      const url = new URL(bruta.replace(/[),.;]+$/, ""))
      if (urlEmEscopo(url.toString(), ctx) && !encontrados.has(url.toString())) {
        encontrados.add(url.toString())
        ctx.urls.add(url.toString())
        if ([...url.searchParams.keys()].length > 0) ctx.urlsComParametros.add(url.toString())
        await upsertAsset(scanId, "URL", url.toString(), null, { fonte: "js" })
      }
    } catch {
      // URL inválida no bundle: ignora.
    }
  }

  let casamento: RegExpExecArray | null

  padrao.lastIndex = 0
  while ((casamento = padrao.exec(corpo)) !== null) {
    const caminho = casamento[1] ?? ""
    const queryBruta = (casamento[2] ?? "").replace(/\$\{[^}]*\}/g, "test")

    const base = new URL(script)
    try {
      const url = new URL(caminho.replace(/\$\{[^}]*\}/g, ""), base.origin)
      if (queryBruta) {
        for (const par of queryBruta.split("&")) {
          const [chave, valor] = par.split("=")
          if (chave) url.searchParams.set(chave, valor?.trim() || "test")
        }
      }
      await registrar(url.toString(), script)
    } catch {
      continue
    }

    if (encontrados.size >= 80) break
  }

  // Segunda passada: caminho absoluto sem aspas (bundle concatenado).
  padraoSolto.lastIndex = 0
  while ((casamento = padraoSolto.exec(corpo)) !== null) {
    await registrar(casamento[1] ?? "", script)
    if (encontrados.size >= 80) break
  }

  // Terceira passada: URL absoluta (CDN/Supabase em outro host).
  padraoAbsoluto.lastIndex = 0
  while ((casamento = padraoAbsoluto.exec(corpo)) !== null) {
    await registrarAbsoluta(casamento[0] ?? "")
  }
}
