/**
 * Memória do alvo — camada "semântica + episódica" do worker, sem vector DB.
 *
 * Pesquisa (Redis/Oracle/Red Hat, 2026) mostra o padrão: memória em camadas,
 * leitura antes de raciocinar e escrita depois de agir. Aqui:
 *
 *  - episódica: scans anteriores do MESMO alvo/usuário (o que rodou, quando);
 *  - semântica: achados, técnicas já testadas/limpas e URLs já vistas,
 *    deduplicados e resumidos por recência/importância;
 *  - working: `Contexto` do scan atual (coverage/eventos) que já vai no prompt.
 *
 * Tudo lido do Postgres existente: zero infra nova, zero custo de embedding.
 * O resumo é determinístico e limitado, para não inflar o prompt.
 */
import { pool } from "../db"
import type { Contexto } from "../pipeline"

const MAX_SCANS_MEMORIA = 5
const MAX_ACHADOS_MEMORIA = 20
const MAX_TECNICAS = 25
const MAX_URLS = 25
const LIMITE_RESUMO = 1_600

export type MemoriaAlvo = {
  scansAnteriores: number
  ultimaEm: string | null
  achados: {
    titulo: string
    severidade: string
    ferramenta: string
    url: string | null
  }[]
  tecnicasTestadas: string[]
  tecnicasLimpas: string[]
  urlsTestadas: string[]
}

function extrairUrls(texto: string): string[] {
  return [...texto.matchAll(/https?:\/\/[^\s,;)"']+/g)].map((m) => m[0])
}

/**
 * Carrega o que já se sabe deste alvo. Devolve null quando é o primeiro scan.
 * Nunca lança: falha de memória não pode derrubar a varredura.
 */
export async function carregarMemoriaAlvo(
  ctx: Contexto
): Promise<MemoriaAlvo | null> {
  try {
    const alvo = ctx.scan.target
    const { rows: scans } = await pool.query<{
      id: string
      createdAt: Date
    }>(
      `SELECT id, "createdAt"
         FROM scans
        WHERE "userId" = $1::uuid
          AND target = $2
          AND id <> $3::uuid
          AND status = 'COMPLETED'
        ORDER BY "createdAt" DESC
        LIMIT ${MAX_SCANS_MEMORIA}`,
      [ctx.scan.userId, alvo, ctx.scanId]
    )

    if (scans.length === 0) return null

    const ids = scans.map((scan) => scan.id)

    const { rows: achados } = await pool.query<{
      title: string
      severity: string
      tool: string
      url: string | null
    }>(
      `SELECT title, severity, tool, url
         FROM findings
        WHERE "scanId" = ANY($1::uuid[])
        ORDER BY "createdAt" DESC
        LIMIT ${MAX_ACHADOS_MEMORIA}`,
      [ids]
    )

    const { rows: cobertura } = await pool.query<{
      technique: string
      result: string
      reason: string | null
    }>(
      `SELECT technique, result, reason
         FROM coverage
        WHERE "scanId" = ANY($1::uuid[])
        ORDER BY "createdAt" DESC`,
      [ids]
    )

    const porTecnica = new Map<string, string>()
    const urls = new Set<string>()

    for (const linha of cobertura) {
      if (!linha.technique.startsWith("matriz/") && !porTecnica.has(linha.technique)) {
        porTecnica.set(linha.technique, linha.result)
      }
      if (linha.reason) {
        for (const url of extrairUrls(linha.reason)) urls.add(url)
      }
    }

    for (const achado of achados) {
      if (achado.url) urls.add(achado.url)
    }

    const tecnicasTestadas: string[] = []
    const tecnicasLimpas: string[] = []
    for (const [tecnica, resultado] of porTecnica) {
      if (resultado === "tested") tecnicasTestadas.push(tecnica)
      else if (resultado === "clean") tecnicasLimpas.push(tecnica)
    }

    return {
      scansAnteriores: scans.length,
      ultimaEm: scans[0]?.createdAt?.toISOString() ?? null,
      achados: achados.map((achado) => ({
        titulo: achado.title,
        severidade: achado.severity,
        ferramenta: achado.tool,
        url: achado.url,
      })),
      tecnicasTestadas: tecnicasTestadas.slice(0, MAX_TECNICAS),
      tecnicasLimpas: tecnicasLimpas.slice(0, MAX_TECNICAS),
      urlsTestadas: [...urls].slice(0, MAX_URLS),
    }
  } catch {
    return null
  }
}

/** Resumo textual curto para injetar no prompt (determinístico, capado). */
export function resumoMemoria(memoria: MemoriaAlvo | null): string | null {
  if (!memoria) return null

  const linhas: string[] = [
    `Memória do alvo (${memoria.scansAnteriores} scan(s) anterior(es), último em ${memoria.ultimaEm ?? "?"}):`,
  ]

  if (memoria.achados.length > 0) {
    linhas.push(
      `Achados já registrados (não repita como novidade): ${memoria.achados
        .slice(0, 12)
        .map(
          (achado) =>
            `${achado.severidade} ${achado.ferramenta}: ${achado.titulo}`
        )
        .join(" | ")}`
    )
  } else {
    linhas.push("Nenhum achado registrado antes.")
  }

  if (memoria.tecnicasLimpas.length > 0) {
    linhas.push(
      `Técnicas já testadas SEM achado (não gaste tempo de novo): ${memoria.tecnicasLimpas.join(", ")}`
    )
  }
  if (memoria.tecnicasTestadas.length > 0) {
    linhas.push(
      `Técnicas já exercitadas: ${memoria.tecnicasTestadas.join(", ")}`
    )
  }
  if (memoria.urlsTestadas.length > 0) {
    linhas.push(
      `URLs/parâmetros já vistos: ${memoria.urlsTestadas.slice(0, 10).join(", ")}`
    )
  }

  return linhas.join("\n").slice(0, LIMITE_RESUMO)
}
