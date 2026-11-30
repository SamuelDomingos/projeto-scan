import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import PDFDocument from "pdfkit"

import { PrismaService } from "../prisma/prisma.service"

export type ReportFormat = "html" | "pdf"

export type ReportQuery = {
  format?: string
  brand?: string
  logo?: string
}

export type ResultadoRelatorio = {
  formato: ReportFormat
  conteudo: string | Buffer
  nomeArquivo?: string
}

const BRAND_PADRAO = "Project Scan"
const LIMITE_EVIDENCIA = 1200
const LIMITE_ATIVOS = 200

const ORDEM_SEVERIDADE = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"] as const

const ROTULO_SEVERIDADE: Record<string, string> = {
  CRITICAL: "Crítica",
  HIGH: "Alta",
  MEDIUM: "Média",
  LOW: "Baixa",
  INFO: "Informativa",
}

const COR_SEVERIDADE: Record<string, string> = {
  CRITICAL: "#b91c1c",
  HIGH: "#dc2626",
  MEDIUM: "#d97706",
  LOW: "#2563eb",
  INFO: "#6b7280",
}

const ROTULO_COBERTURA: Record<string, string> = {
  tested: "Testado",
  clean: "Limpo",
  skipped: "Pulado",
}

type AchadoRelatorio = {
  id: string
  title: string
  severity: string
  status: string
  tool: string
  cwe: string | null
  url: string | null
  asset: string | null
  description: string | null
  evidence: string | null
  remediation: string | null
  createdAt: Date
  evidences: { kind: string; content: string; sha256: string }[]
}

type ContagemSeveridade = { severidade: string; rotulo: string; total: number }

export type ScanRelatorio = {
  id: string
  target: string
  label: string | null
  score: number | null
  intensity: string
  status: string
  createdAt: Date
  finishedAt: Date | null
  domain: { name: string }
  findings: AchadoRelatorio[]
  coverage: { technique: string; result: string; reason: string | null }[]
  findingLinks: {
    relation: string
    rationale: string | null
    fromFinding: { id: string; title: string; severity: string }
    toFinding: { id: string; title: string; severity: string }
  }[]
  assets: { type: string; value: string }[]
}

@Injectable()
export class ReportService {
  constructor(private readonly prisma: PrismaService) {}

  async gerar(
    userId: string,
    scanId: string,
    query: ReportQuery,
  ): Promise<ResultadoRelatorio> {
    const formato = (query.format ?? "html").trim().toLowerCase()
    if (formato !== "html" && formato !== "pdf") {
      throw new BadRequestException("Formato inválido. Use html ou pdf.")
    }

    const scan = await this.carregar(userId, scanId)
    const brand = this.normalizarBrand(query.brand)
    const logo = this.normalizarLogo(query.logo)

    if (formato === "pdf") {
      return {
        formato: "pdf",
        conteudo: await this.gerarPdf(scan, brand),
        nomeArquivo: `relatorio-${scan.id}.pdf`,
      }
    }

    return { formato: "html", conteudo: this.gerarHtml(scan, brand, logo) }
  }

  private async carregar(userId: string, scanId: string): Promise<ScanRelatorio> {
    const scan = await this.prisma.scan.findFirst({
      where: { id: scanId, userId },
      include: {
        domain: { select: { name: true } },
        findings: {
          orderBy: [{ severity: "asc" }, { createdAt: "asc" }],
          include: {
            evidences: {
              select: { kind: true, content: true, sha256: true },
              orderBy: { createdAt: "asc" },
              take: 3,
            },
          },
        },
        coverage: { orderBy: { technique: "asc" } },
        findingLinks: {
          include: {
            fromFinding: { select: { id: true, title: true, severity: true } },
            toFinding: { select: { id: true, title: true, severity: true } },
          },
        },
        assets: {
          orderBy: [{ type: "asc" }, { value: "asc" }],
          take: LIMITE_ATIVOS,
        },
      },
    })

    if (!scan) throw new NotFoundException("Scan não encontrado")
    return scan
  }

  private normalizarBrand(brand?: string): string {
    const valor = (brand ?? "").trim()
    if (!valor) return BRAND_PADRAO
    return valor.slice(0, 80)
  }

  /** Só aceita logo http/https: evita `javascript:` e data URIs no HTML. */
  private normalizarLogo(logo?: string): string | null {
    const valor = (logo ?? "").trim()
    if (!valor) return null

    try {
      const url = new URL(valor)
      if (url.protocol !== "http:" && url.protocol !== "https:") return null
      return url.toString()
    } catch {
      return null
    }
  }

  private contarSeveridades(findings: AchadoRelatorio[]): ContagemSeveridade[] {
    return ORDEM_SEVERIDADE.map((severidade) => ({
      severidade,
      rotulo: ROTULO_SEVERIDADE[severidade] ?? severidade,
      total: findings.filter((item) => item.severity === severidade).length,
    }))
  }

  private evidenciaDoAchado(achado: AchadoRelatorio): string | null {
    const direta = achado.evidence?.trim()
    if (direta) return direta

    const primeira = achado.evidences?.find((item) => item.content?.trim())
    return primeira ? `${primeira.content}`.trim() : null
  }

  private gerarHtml(
    scan: ScanRelatorio,
    brand: string,
    logo: string | null,
  ): string {
    const geradoEm = dataUtc(new Date())
    const finalizadoEm = dataUtc(scan.finishedAt ?? scan.createdAt)
    const contagens = this.contarSeveridades(scan.findings)
    const totalAchados = scan.findings.length

    const linhasSeveridade = contagens
      .map(
        (item) =>
          `<tr><td><span class="pill sev-${item.severidade.toLowerCase()}">${escapeHtml(item.rotulo)}</span></td><td class="num">${item.total}</td></tr>`,
      )
      .join("")

    const achadosHtml =
      scan.findings.length === 0
        ? `<p class="vazio">Nenhum achado registrado neste scan.</p>`
        : scan.findings
            .map((achado, indice) => {
              const evidencia = this.evidenciaDoAchado(achado)
              return [
                `<article class="achado">`,
                `<div class="achado-topo">`,
                `<span class="pill sev-${achado.severity.toLowerCase()}">${escapeHtml(ROTULO_SEVERIDADE[achado.severity] ?? achado.severity)}</span>`,
                `<h3>${indice + 1}. ${escapeHtml(achado.title)}</h3>`,
                `</div>`,
                `<p class="meta">Ferramenta: ${escapeHtml(achado.tool)} · Status: ${escapeHtml(achado.status)}${achado.asset ? ` · Ativo: ${escapeHtml(achado.asset)}` : ""}${achado.url ? ` · URL: ${escapeHtml(achado.url)}` : ""}${achado.cwe ? ` · CWE: ${escapeHtml(achado.cwe)}` : ""}</p>`,
                achado.description
                  ? `<p>${escapeHtml(achado.description)}</p>`
                  : "",
                evidencia
                  ? `<pre>${escapeHtml(truncar(evidencia, LIMITE_EVIDENCIA))}</pre>`
                  : "",
                achado.remediation
                  ? `<p class="correcao"><strong>Correção:</strong> ${escapeHtml(achado.remediation)}</p>`
                  : "",
                `</article>`,
              ].join("")
            })
            .join("")

    const coberturaHtml =
      scan.coverage.length === 0
        ? `<p class="vazio">Cobertura não registrada.</p>`
        : `<table><thead><tr><th>Técnica</th><th>Resultado</th><th>Motivo</th></tr></thead><tbody>${scan.coverage
            .map(
              (item) =>
                `<tr><td>${escapeHtml(item.technique)}</td><td>${escapeHtml(ROTULO_COBERTURA[item.result] ?? item.result)}</td><td>${escapeHtml(item.reason ?? "—")}</td></tr>`,
            )
            .join("")}</tbody></table>`

    const cadeiasHtml =
      scan.findingLinks.length === 0
        ? `<p class="vazio">Nenhuma cadeia de exploração registrada.</p>`
        : `<ul class="cadeias">${scan.findingLinks
            .map(
              (link) =>
                `<li><strong>${escapeHtml(link.fromFinding.title)}</strong> <span class="meta">[${escapeHtml(ROTULO_SEVERIDADE[link.fromFinding.severity] ?? link.fromFinding.severity)}]</span> → <em>${escapeHtml(link.relation)}</em> → <strong>${escapeHtml(link.toFinding.title)}</strong> <span class="meta">[${escapeHtml(ROTULO_SEVERIDADE[link.toFinding.severity] ?? link.toFinding.severity)}]</span>${link.rationale ? `<div class="meta">${escapeHtml(link.rationale)}</div>` : ""}</li>`,
            )
            .join("")}</ul>`

    const ativosHtml = this.resumoAtivosHtml(scan.assets)

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Relatório de pentest — ${escapeHtml(scan.target)}</title>
<style>
  :root { --primary: #c81e1e; --primary-dark: #991b1b; --texto: #1f2937; --muted: #6b7280; --borda: #e5e7eb; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 40px; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: var(--texto); background: #ffffff; font-size: 14px; line-height: 1.55; }
  .folha { max-width: 900px; margin: 0 auto; }
  header.topo { display: flex; align-items: center; gap: 16px; border-bottom: 4px solid var(--primary); padding-bottom: 18px; margin-bottom: 24px; }
  header.topo img { max-height: 56px; max-width: 180px; object-fit: contain; }
  header.topo h1 { margin: 0; font-size: 26px; color: var(--primary); letter-spacing: -0.01em; }
  header.topo p { margin: 2px 0 0; color: var(--muted); font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; }
  .resumo { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 28px; }
  .resumo div { border: 1px solid var(--borda); border-left: 3px solid var(--primary); border-radius: 6px; padding: 10px 12px; }
  .resumo span { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin-bottom: 4px; }
  .resumo strong { font-size: 15px; word-break: break-word; }
  .score { color: var(--primary); font-size: 20px !important; }
  h2 { font-size: 17px; margin: 32px 0 12px; padding-bottom: 6px; border-bottom: 1px solid var(--borda); color: var(--primary-dark); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--borda); vertical-align: top; }
  th { background: #fafafa; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
  td.num { width: 70px; text-align: right; font-variant-numeric: tabular-nums; }
  .pill { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: #ffffff; }
  .sev-critical { background: #b91c1c; } .sev-high { background: #dc2626; } .sev-medium { background: #d97706; } .sev-low { background: #2563eb; } .sev-info { background: #6b7280; }
  .achado { border: 1px solid var(--borda); border-radius: 8px; padding: 14px 16px; margin-bottom: 14px; page-break-inside: avoid; }
  .achado-topo { display: flex; align-items: center; gap: 10px; }
  .achado h3 { margin: 0; font-size: 14px; }
  .meta { color: var(--muted); font-size: 12px; margin: 6px 0; }
  pre { background: #f9fafb; border: 1px solid var(--borda); border-left: 3px solid var(--primary); border-radius: 6px; padding: 10px 12px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; font-size: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .correcao { background: #fef2f2; border-radius: 6px; padding: 10px 12px; }
  .vazio { color: var(--muted); font-style: italic; }
  ul.cadeias { padding-left: 18px; }
  ul.cadeias li { margin-bottom: 8px; }
  footer { margin-top: 40px; padding-top: 16px; border-top: 2px solid var(--primary); color: var(--muted); font-size: 11px; }
</style>
</head>
<body>
<div class="folha">
<header class="topo">
  ${logo ? `<img src="${escapeHtml(logo)}" alt="${escapeHtml(brand)}">` : ""}
  <div>
    <h1>${escapeHtml(brand)}</h1>
    <p>Relatório de pentest</p>
  </div>
</header>

<section class="resumo">
  <div><span>Alvo</span><strong>${escapeHtml(scan.target)}</strong></div>
  <div><span>Domínio</span><strong>${escapeHtml(scan.domain.name)}</strong></div>
  <div><span>Score</span><strong class="score">${scan.score === null ? "não calculado" : escapeHtml(scan.score)}</strong></div>
  <div><span>Intensidade</span><strong>${escapeHtml(scan.intensity)}</strong></div>
  <div><span>Status</span><strong>${escapeHtml(scan.status)}</strong></div>
  <div><span>Execução (UTC)</span><strong>${escapeHtml(finalizadoEm)}</strong></div>
  <div><span>Gerado em (UTC)</span><strong>${escapeHtml(geradoEm)}</strong></div>
</section>

<h2>Resumo de severidades</h2>
<table>
  <thead><tr><th>Severidade</th><th class="num">Achados</th></tr></thead>
  <tbody>${linhasSeveridade}</tbody>
  <tfoot><tr><th>Total</th><th class="num">${totalAchados}</th></tr></tfoot>
</table>

<h2>Achados (${totalAchados})</h2>
${achadosHtml}

<h2>Cobertura</h2>
${coberturaHtml}

<h2>Cadeias de exploração</h2>
${cadeiasHtml}

<h2>Ativos descobertos</h2>
${ativosHtml}

<footer>
  <p>Relatório gerado a partir de um scan autorizado. O responsável pelo alvo confirmou autorização escrita (Scan.authorizationConfirmed) e a intensidade executada foi <strong>${escapeHtml(scan.intensity)}</strong>. Achados devem ser validados pelo time responsável antes de qualquer ação corretiva ou divulgação.</p>
  <p>Este documento não substitui a validação humana e não autoriza testes em alvos de terceiros.</p>
</footer>
</div>
</body>
</html>`
  }

  private resumoAtivosHtml(assets: { type: string; value: string }[]): string {
    if (assets.length === 0) {
      return `<p class="vazio">Nenhum ativo registrado.</p>`
    }

    const porTipo = new Map<string, number>()
    for (const ativo of assets) {
      porTipo.set(ativo.type, (porTipo.get(ativo.type) ?? 0) + 1)
    }

    return [
      `<table><thead><tr><th>Tipo</th><th class="num">Ativos</th></tr></thead><tbody>`,
      [...porTipo.entries()]
        .map(
          ([tipo, total]) =>
            `<tr><td>${escapeHtml(tipo)}</td><td class="num">${total}</td></tr>`,
        )
        .join(""),
      `</tbody></table>`,
    ].join("")
  }

  private async gerarPdf(scan: ScanRelatorio, brand: string): Promise<Buffer> {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      info: {
        Title: `Relatório de pentest — ${scan.target}`,
        Author: brand,
        Subject: "Relatório de pentest",
      },
    })

    const partes: Buffer[] = []
    doc.on("data", (parte: Buffer) => partes.push(parte))
    const finalizado = new Promise<Buffer>((resolve, reject) => {
      doc.on("end", () => resolve(Buffer.concat(partes)))
      doc.on("error", reject)
    })

    const larguraConteudo =
      doc.page.width - doc.page.margins.left - doc.page.margins.right

    doc.font("Helvetica-Bold").fontSize(22).fillColor("#c81e1e").text(brand)
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#6b7280")
      .text("RELATÓRIO DE PENTEST", { characterSpacing: 1.5 })
    doc.moveDown(0.4)
    desenharRegua(doc)

    doc.moveDown(0.8)
    doc.font("Helvetica-Bold").fontSize(15).fillColor("#1f2937").text(scan.target)
    doc.moveDown(0.4)

    const meta = [
      `Domínio: ${scan.domain.name}`,
      `Score: ${scan.score === null ? "não calculado" : scan.score}`,
      `Intensidade: ${scan.intensity}`,
      `Status: ${scan.status}`,
      `Execução (UTC): ${dataUtc(scan.finishedAt ?? scan.createdAt)}`,
      `Gerado em (UTC): ${dataUtc(new Date())}`,
    ]
    doc.font("Helvetica").fontSize(9).fillColor("#374151")
    for (const linha of meta) doc.text(linha)

    const contagens = this.contarSeveridades(scan.findings)

    doc.moveDown(1)
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#991b1b").text("Resumo de severidades")
    doc.moveDown(0.4)
    tabela(
      doc,
      ["Severidade", "Achados"],
      [larguraConteudo - 90, 90],
      contagens.map((item) => [item.rotulo, String(item.total)]),
    )
    doc.moveDown(0.4)
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor("#1f2937")
      .text(`Total de achados: ${scan.findings.length}`)

    doc.moveDown(1)
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#991b1b").text(`Achados (${scan.findings.length})`)
    doc.moveDown(0.4)

    if (scan.findings.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#6b7280").text("Nenhum achado registrado neste scan.")
    }

    for (const [indice, achado] of scan.findings.entries()) {
      garantirEspaco(doc, 90)
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor(COR_SEVERIDADE[achado.severity] ?? "#1f2937")
        .text(`[${ROTULO_SEVERIDADE[achado.severity] ?? achado.severity}] ${indice + 1}. ${achado.title}`)

      const detalhe = [
        `Ferramenta: ${achado.tool}`,
        `Status: ${achado.status}`,
        achado.asset ? `Ativo: ${achado.asset}` : "",
        achado.url ? `URL: ${achado.url}` : "",
        achado.cwe ? `CWE: ${achado.cwe}` : "",
      ]
        .filter(Boolean)
        .join("  |  ")

      doc.font("Helvetica").fontSize(8).fillColor("#6b7280").text(detalhe)

      if (achado.description) {
        doc.moveDown(0.2)
        doc.font("Helvetica").fontSize(9).fillColor("#374151").text(achado.description)
      }

      const evidencia = this.evidenciaDoAchado(achado)
      if (evidencia) {
        doc.moveDown(0.2)
        doc
          .font("Courier")
          .fontSize(8)
          .fillColor("#1f2937")
          .text(truncar(evidencia, LIMITE_EVIDENCIA))
      }

      if (achado.remediation) {
        doc.moveDown(0.2)
        doc.font("Helvetica-Oblique").fontSize(8.5).fillColor("#991b1b").text(`Correção: ${achado.remediation}`)
      }

      doc.moveDown(0.8)
    }

    doc.moveDown(0.6)
    garantirEspaco(doc, 80)
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#991b1b").text("Cobertura")
    doc.moveDown(0.4)
    if (scan.coverage.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#6b7280").text("Cobertura não registrada.")
    } else {
      tabela(
        doc,
        ["Técnica", "Resultado", "Motivo"],
        [larguraConteudo * 0.4, larguraConteudo * 0.2, larguraConteudo * 0.4],
        scan.coverage.map((item) => [
          item.technique,
          ROTULO_COBERTURA[item.result] ?? item.result,
          item.reason ?? "-",
        ]),
      )
    }

    doc.moveDown(1)
    garantirEspaco(doc, 80)
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#991b1b").text("Cadeias de exploração")
    doc.moveDown(0.4)
    if (scan.findingLinks.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#6b7280").text("Nenhuma cadeia de exploração registrada.")
    } else {
      for (const link of scan.findingLinks) {
        garantirEspaco(doc, 40)
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor("#1f2937")
          .text(
            `${link.fromFinding.title} [${ROTULO_SEVERIDADE[link.fromFinding.severity] ?? link.fromFinding.severity}] -> ${link.relation} -> ${link.toFinding.title} [${ROTULO_SEVERIDADE[link.toFinding.severity] ?? link.toFinding.severity}]`,
          )
        if (link.rationale) {
          doc.font("Helvetica").fontSize(8).fillColor("#6b7280").text(link.rationale)
        }
        doc.moveDown(0.4)
      }
    }

    doc.moveDown(1)
    garantirEspaco(doc, 90)
    desenharRegua(doc)
    doc.moveDown(0.6)
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor("#6b7280")
      .text(
        `Relatório gerado a partir de um scan autorizado. O responsável pelo alvo confirmou autorização escrita (Scan.authorizationConfirmed) e a intensidade executada foi ${scan.intensity}. Achados devem ser validados pelo time responsável antes de qualquer ação corretiva ou divulgação. Este documento não substitui a validação humana e não autoriza testes em alvos de terceiros.`,
      )

    doc.end()
    return finalizado
  }
}

function escapeHtml(valor: unknown): string {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function truncar(texto: string, limite: number): string {
  if (texto.length <= limite) return texto
  return `${texto.slice(0, limite)}...`
}

function dataUtc(data: Date): string {
  return `${data.toISOString().replace("T", " ").slice(0, 16)} UTC`
}

function desenharRegua(doc: PDFKit.PDFDocument): void {
  const y = doc.y
  doc
    .moveTo(doc.page.margins.left, y)
    .lineTo(doc.page.width - doc.page.margins.right, y)
    .lineWidth(2)
    .strokeColor("#c81e1e")
    .stroke()
}

function garantirEspaco(doc: PDFKit.PDFDocument, altura: number): void {
  const limite = doc.page.height - doc.page.margins.bottom
  if (doc.y + altura > limite) doc.addPage()
}

function tabela(
  doc: PDFKit.PDFDocument,
  cabecalho: string[],
  larguras: number[],
  linhas: string[][],
): void {
  const x0 = doc.page.margins.left
  const alturaLinha = 18

  const desenharLinha = (valores: string[], cabecalhoLinha: boolean): void => {
    garantirEspaco(doc, alturaLinha + 2)
    const y = doc.y
    let x = x0

    doc
      .font(cabecalhoLinha ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8.5)
      .fillColor(cabecalhoLinha ? "#6b7280" : "#1f2937")

    valores.forEach((valor, indice) => {
      doc.text(valor, x + 3, y + 5, {
        width: Math.max(10, larguras[indice] - 6),
        height: alturaLinha - 6,
        ellipsis: true,
      })
      x += larguras[indice]
    })

    doc.y = y + alturaLinha
    doc
      .moveTo(x0, doc.y)
      .lineTo(x0 + larguras.reduce((total, largura) => total + largura, 0), doc.y)
      .lineWidth(0.5)
      .strokeColor("#e5e7eb")
      .stroke()
  }

  desenharLinha(cabecalho, true)
  for (const linha of linhas) desenharLinha(linha, false)
}
