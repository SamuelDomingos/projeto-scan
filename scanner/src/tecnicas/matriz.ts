import type { Contexto } from "../pipeline"
import { MAPA_COBERTURA, TECNICAS } from "./catalogo"
import { carregarCobertura, lerCobertura } from "./cobertura"
import { MOTIVO_ARTEFATO, type Artefato, type LinhaMatriz, type Tecnica } from "./tipos"

function artefatos(ctx: Contexto): Record<Artefato, boolean> {
  return {
    url_param: ctx.urlsComParametros.size > 0,
    form_post: ctx.formulariosPost.length > 0,
    html: ctx.urls.size > 0 || ctx.vivos.size > 0,
    js: true,
    cookie: Boolean(ctx.cookie),
    header: ctx.vivos.size > 0,
    graphql: true,
    bucket: true,
    porta: ctx.portas.length > 0,
    credencial: Boolean(ctx.cookie),
    credencial2: Boolean(ctx.cookie2),
    upload: ctx.formulariosUpload.length > 0,
    browser: true,
  }
}

function gateAberto(ctx: Contexto, tecnica: Tecnica): boolean {
  if (!tecnica.gate) return true
  const intensidade = (ctx.scan.intensity || "").toLowerCase()
  return (
    intensidade === "aggressive" &&
    ctx.scan.authorizationExploit &&
    ctx.scan.authorizationConfirmed
  )
}

export async function avaliarMatriz(
  ctx: Contexto
): Promise<LinhaMatriz[]> {
  const cobertura = lerCobertura(await carregarCobertura(ctx.scanId))
  const presentes = artefatos(ctx)
  const linhas: LinhaMatriz[] = []

  for (const tecnica of TECNICAS) {
    if (tecnica.manual) {
      linhas.push({
        id: tecnica.id,
        nome: tecnica.nome,
        classe: tecnica.classe,
        cwe: tecnica.cwe,
        status: "skipped",
        motivo: tecnica.manual,
      })
      continue
    }

    if (!gateAberto(ctx, tecnica)) {
      linhas.push({
        id: tecnica.id,
        nome: tecnica.nome,
        classe: tecnica.classe,
        cwe: tecnica.cwe,
        status: "skipped",
        motivo: `exige intensity=aggressive + authorizationExploit (atual: ${ctx.scan.intensity})`,
      })
      continue
    }

    const ausente = tecnica.exige.find((artefato) => !presentes[artefato])
    if (ausente) {
      linhas.push({
        id: tecnica.id,
        nome: tecnica.nome,
        classe: tecnica.classe,
        cwe: tecnica.cwe,
        status: "skipped",
        motivo: MOTIVO_ARTEFATO[ausente],
      })
      continue
    }

    const nomes = MAPA_COBERTURA[tecnica.id] ?? []
    const registro = nomes
      .map((nome) => cobertura.get(nome))
      .find((item) => item !== undefined)

    if (!registro) {
      linhas.push({
        id: tecnica.id,
        nome: tecnica.nome,
        classe: tecnica.classe,
        cwe: tecnica.cwe,
        status: "skipped",
        motivo: "não executada nesta rodada (orçamento/ordem)",
      })
      continue
    }

    linhas.push({
      id: tecnica.id,
      nome: tecnica.nome,
      classe: tecnica.classe,
      cwe: tecnica.cwe,
      status: registro.result === "tested" ? "tested" : "clean",
      motivo: registro.reason ?? "",
    })
  }

  return linhas
}

/** Técnicas aplicáveis que ainda não foram executadas — insumo do planejador. */
export async function tecnicasPendentes(ctx: Contexto): Promise<string[]> {
  const linhas = await avaliarMatriz(ctx)
  return linhas
    .filter((linha) => linha.status === "skipped" && linha.motivo.includes("orçamento"))
    .map((linha) => linha.id)
}
