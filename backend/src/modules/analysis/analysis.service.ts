import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"

import { PrismaService } from "../prisma/prisma.service"

type AchadoResposta = {
  id: string
  explanation?: string
  correctionPrompt?: string
}

type RespostaIA = {
  summary?: string
  priorities?: string[]
  findings?: AchadoResposta[]
}

export type ResultadoAnalise = {
  summary: string
  model: string
  generatedAt: Date
  findings: AchadoResposta[]
}

const LIMITE_ACHADOS = 30
const LIMITE_EVIDENCIA = 900

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private get ai() {
    return {
      baseUrl: this.config.getOrThrow<string>("ai.baseUrl"),
      apiKey: this.config.get<string>("ai.apiKey") ?? "",
      model: this.config.getOrThrow<string>("ai.model"),
      timeoutMs: this.config.getOrThrow<number>("ai.timeoutMs"),
    }
  }

  /** A análise só existe com um endpoint compatível com OpenAI configurado. */
  get configurada(): boolean {
    return Boolean(this.ai.baseUrl)
  }

  async analisar(userId: string, scanId: string): Promise<ResultadoAnalise> {
    if (!this.configurada) {
      throw new ServiceUnavailableException(
        "Análise por IA não configurada. Defina AI_BASE_URL/AI_MODEL (endpoint compatível com OpenAI).",
      )
    }

    const scan = await this.prisma.scan.findFirst({
      where: { id: scanId, userId },
      include: {
        domain: { select: { name: true } },
        findings: {
          orderBy: [{ severity: "asc" }, { createdAt: "asc" }],
          take: LIMITE_ACHADOS,
        },
        assets: { orderBy: [{ type: "asc" }, { value: "asc" }], take: 400 },
        coverage: { orderBy: { technique: "asc" }, take: 200 },
        findingLinks: {
          include: {
            fromFinding: { select: { title: true, severity: true } },
            toFinding: { select: { title: true, severity: true } },
          },
        },
      },
    })

    if (!scan) throw new NotFoundException("Scan não encontrado")

    if (scan.status !== "COMPLETED") {
      throw new BadRequestException(
        "A análise por IA só roda em scans concluídos.",
      )
    }

    const resposta = await this.consultarModelo(
      scan.target,
      scan.score,
      scan.findings,
      {
        ativos: resumirAtivos(scan.assets),
        cobertura: resumirCobertura(scan.coverage),
        cadeias: scan.findingLinks.map(
          (link) =>
            `${link.fromFinding.title} → ${link.toFinding.title} (${link.relation})`,
        ),
      }
    )

    const resumo = this.montarResumo(resposta)

    const geradoEm = new Date()

    await this.prisma.$transaction([
      this.prisma.scan.update({
        where: { id: scan.id },
        data: {
          aiSummary: resumo,
          aiModel: this.ai.model,
          aiGeneratedAt: geradoEm,
        },
      }),
      ...(resposta.findings ?? [])
        .filter(
          (item): item is AchadoResposta & { correctionPrompt: string } =>
            typeof item?.id === "string" && Boolean(item.correctionPrompt?.trim()),
        )
        .map((item) =>
          this.prisma.finding.updateMany({
            where: { id: item.id, scanId: scan.id },
            data: { aiPrompt: item.correctionPrompt.trim() },
          }),
        ),
    ])

    return {
      summary: resumo,
      model: this.ai.model,
      generatedAt: geradoEm,
      findings: resposta.findings ?? [],
    }
  }

  private montarResumo(resposta: RespostaIA): string {
    const partes: string[] = []

    if (resposta.summary?.trim()) partes.push(resposta.summary.trim())

    const prioridades = (resposta.priorities ?? [])
      .map((item) => item?.trim())
      .filter((item): item is string => Boolean(item))

    if (prioridades.length > 0) {
      partes.push(
        ["### Prioridades", ...prioridades.map((item) => `- ${item}`)].join("\n"),
      )
    }

    return partes.join("\n\n") || "O modelo não retornou resumo."
  }

  private async consultarModelo(
    alvo: string,
    score: number | null,
    findings: {
      id: string
      title: string
      severity: string
      status: string
      tool: string
      asset: string | null
      url: string | null
      cwe: string | null
      description: string | null
      evidence: string | null
    }[],
    contexto: {
      ativos: Record<string, string[]>
      cobertura: { tested: number; clean: number; skipped: string[] }
      cadeias: string[]
    },
  ): Promise<RespostaIA> {
    const { baseUrl, apiKey, model, timeoutMs } = this.ai

    const achados = findings.map((item) => ({
      id: item.id,
      title: item.title,
      severity: item.severity,
      status: item.status,
      tool: item.tool,
      asset: item.asset,
      url: item.url,
      cwe: item.cwe,
      description: item.description?.slice(0, 600) ?? null,
      evidence: item.evidence?.slice(0, LIMITE_EVIDENCIA) ?? null,
    }))

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const resposta = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content:
                "Você é um analista sênior de segurança ofensiva. Responda SOMENTE com JSON válido, sem markdown e sem texto fora do objeto. Escreva em português do Brasil, de forma objetiva e verificável. Nunca invente achados que não estejam na lista.",
            },
            {
              role: "user",
              content: [
                `Alvo: ${alvo}`,
                `Score atual (0-100, maior é melhor): ${score ?? "não calculado"}`,
                "",
                "Grafo de ativos descoberto (amostra por tipo):",
                JSON.stringify(contexto.ativos, null, 2),
                "",
                `Cobertura: ${contexto.cobertura.tested} técnica(s) testada(s), ${contexto.cobertura.clean} sem achado, ${contexto.cobertura.skipped.length} pulada(s).`,
                ...(contexto.cobertura.skipped.length > 0
                  ? [
                      "Testes pulados (motivo — trate como lacuna de cobertura):",
                      ...contexto.cobertura.skipped.slice(0, 10).map((item) => `- ${item}`),
                    ]
                  : []),
                "",
                ...(contexto.cadeias.length > 0
                  ? [
                      "Cadeias já detectadas pelo correlacionador:",
                      ...contexto.cadeias.map((item) => `- ${item}`),
                    ]
                  : ["Nenhuma cadeia detectada automaticamente."]),
                "",
                "Achados detectados por ferramentas reais (nmap/nuclei/etc):",
                JSON.stringify(achados, null, 2),
                "",
                "Produza JSON com este formato exato:",
                '{"summary":"resumo executivo em 2-4 frases (impacto de negócio, considerando grafo, cobertura e cadeias)",',
                '"priorities":["ordem de correção, 3 a 5 itens"],',
                '"findings":[{"id":"<id do achado>","explanation":"por que importa em 1-2 frases","correctionPrompt":"prompt pronto de correção para colar em uma IA de código"}]}',
                "Inclua todos os achados recebidos em findings. Não crie ids novos.",
                "Se houver lacuna de cobertura relevante (teste pulado), cite no summary o que precisa ser testado depois.",
              ].join("\n"),
            },
          ],
        }),
        signal: controller.signal,
      })

      if (!resposta.ok) {
        const detalhe = await resposta.text().catch(() => "")
        this.logger.error(
          `Provedor de IA respondeu ${resposta.status}: ${detalhe.slice(0, 300)}`,
        )
        throw new ServiceUnavailableException(
          "O provedor de IA recusou a análise. Verifique AI_BASE_URL/AI_MODEL/AI_API_KEY.",
        )
      }

      const corpo = (await resposta.json()) as {
        choices?: { message?: { content?: string } }[]
      }

      const conteudo = corpo.choices?.[0]?.message?.content ?? ""
      return this.extrairJson(conteudo)
    } catch (erro) {
      if (erro instanceof ServiceUnavailableException) throw erro

      const motivo =
        erro instanceof Error && erro.name === "AbortError"
          ? "tempo limite excedido"
          : erro instanceof Error
            ? erro.message
            : String(erro)

      throw new ServiceUnavailableException(
        `Falha ao consultar a IA (${motivo}).`,
      )
    } finally {
      clearTimeout(timeout)
    }
  }

  /** O modelo pode devolver cercas de código ou texto extra; extrai o JSON. */
  private extrairJson(conteudo: string): RespostaIA {
    const limpo = conteudo.replace(/```(?:json)?/gi, "").trim()
    const inicio = limpo.indexOf("{")
    const fim = limpo.lastIndexOf("}")

    if (inicio < 0 || fim <= inicio) {
      throw new ServiceUnavailableException(
        "A IA retornou uma resposta fora do formato esperado.",
      )
    }

    try {
      return JSON.parse(limpo.slice(inicio, fim + 1)) as RespostaIA
    } catch {
      throw new ServiceUnavailableException(
        "A IA retornou um JSON inválido.",
      )
    }
  }
}

/** Agrupa os ativos por tipo, limitando a amostra para caber no contexto. */
function resumirAtivos(
  assets: { type: string; value: string }[],
): Record<string, string[]> {
  const porTipo: Record<string, string[]> = {}

  for (const ativo of assets) {
    const lista = (porTipo[ativo.type] ??= [])
    if (lista.length < 15) lista.push(ativo.value)
  }

  return porTipo
}

/** Resume cobertura: o que foi testado, limpo e o que foi pulado (com motivo). */
function resumirCobertura(
  coverage: { technique: string; result: string; reason: string | null }[],
): { tested: number; clean: number; skipped: string[] } {
  let tested = 0
  let clean = 0
  const skipped: string[] = []

  for (const item of coverage) {
    if (item.result === "tested") tested += 1
    else if (item.result === "clean") clean += 1
    else if (item.result === "skipped") {
      skipped.push(
        `${item.technique}: ${item.reason?.trim() || "sem motivo registrado"}`,
      )
    }
  }

  return { tested, clean, skipped }
}
