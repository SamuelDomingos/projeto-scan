import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"

import { PrismaService } from "../prisma/prisma.service"

const HIBP_URL = "https://haveibeenpwned.com/api/v3/breacheddomain"
const TIMEOUT_MS = 15_000
const TOOL = "hibp"

export type ResultadoLeaks = {
  /** Quantidade de vazamentos distintos que expõem aliases do domínio. */
  breaches: number
  findingsCreated: number
}

@Injectable()
export class LeaksService {
  private readonly logger = new Logger(LeaksService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private get apiKey(): string {
    return (this.config.get<string>("leaks.hibpApiKey") ?? "").trim()
  }

  /** A verificação só existe com HIBP_API_KEY configurada. */
  get configurada(): boolean {
    return Boolean(this.apiKey)
  }

  async verificar(userId: string, scanId: string): Promise<ResultadoLeaks> {
    const scan = await this.prisma.scan.findFirst({
      where: { id: scanId, userId },
      include: { domain: { select: { name: true } } },
    })
    if (!scan) throw new NotFoundException("Scan não encontrado")

    const apiKey = this.apiKey
    if (!apiKey) {
      throw new ServiceUnavailableException(
        "Verificação de vazamentos não configurada (HIBP_API_KEY).",
      )
    }

    const dominio = scan.domain.name.trim().toLowerCase()
    const vazamentos = await this.consultarHibp(dominio, apiKey)

    if (!vazamentos || vazamentos.size === 0) {
      return { breaches: 0, findingsCreated: 0 }
    }

    const existentes = await this.prisma.finding.findMany({
      where: { scanId },
      select: { title: true },
    })
    const titulosExistentes = new Set(existentes.map((item) => item.title))

    const novos = [...vazamentos.entries()].filter(
      ([breach]) => !titulosExistentes.has(this.titulo(breach)),
    )

    if (novos.length > 0) {
      await this.prisma.finding.createMany({
        data: novos.map(([breach, aliases]) => ({
          scanId,
          title: this.titulo(breach),
          severity: "HIGH" as const,
          tool: TOOL,
          asset: dominio,
          description: `${aliases} ${aliases === 1 ? "alias" : "aliases"} do domínio ${dominio} ${aliases === 1 ? "aparece" : "aparecem"} no vazamento "${breach}". Credenciais expostas permitem reuso de senha e acesso não autorizado.`,
          remediation:
            "Revogue e troque as credenciais expostas, ative MFA, verifique reuso de senha em outros serviços e monitore acessos suspeitos.",
        })),
      })
    }

    return { breaches: vazamentos.size, findingsCreated: novos.length }
  }

  private titulo(breach: string): string {
    return `Credenciais expostas em vazamento: ${breach}`
  }

  /**
   * Consulta `breacheddomain`. O retorno do HIBP é um mapa
   * `alias -> [nomes de vazamentos]`; agregamos por vazamento.
   * 404 significa domínio sem registro (zero vazamentos).
   */
  private async consultarHibp(
    dominio: string,
    apiKey: string,
  ): Promise<Map<string, number> | null> {
    let resposta: Response

    try {
      resposta = await fetch(`${HIBP_URL}/${encodeURIComponent(dominio)}`, {
        method: "GET",
        headers: {
          "hibp-api-key": apiKey,
          "user-agent": "Project-Scan/0.1",
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch (erro) {
      const motivo =
        erro instanceof Error && erro.name === "TimeoutError"
          ? "tempo limite excedido"
          : erro instanceof Error
            ? erro.message
            : String(erro)
      throw new ServiceUnavailableException(
        `Falha ao consultar o HIBP (${motivo}).`,
      )
    }

    if (resposta.status === 404) return null

    if (!resposta.ok) {
      const detalhe = await resposta.text().catch(() => "")
      this.logger.error(
        `HIBP respondeu ${resposta.status}: ${detalhe.slice(0, 300)}`,
      )
      throw new ServiceUnavailableException(
        "O HIBP recusou a consulta. Verifique HIBP_API_KEY e o limite de requisições.",
      )
    }

    let corpo: unknown
    try {
      corpo = await resposta.json()
    } catch {
      throw new ServiceUnavailableException("O HIBP retornou uma resposta inválida.")
    }

    const contagem = new Map<string, number>()
    if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) {
      return contagem
    }

    for (const aliases of Object.values(corpo as Record<string, unknown>)) {
      if (!Array.isArray(aliases)) continue

      const vazamentosDoAlias = new Set(
        aliases.filter(
          (item): item is string =>
            typeof item === "string" && item.trim().length > 0,
        ),
      )
      for (const breach of vazamentosDoAlias) {
        contagem.set(breach, (contagem.get(breach) ?? 0) + 1)
      }
    }

    return contagem
  }
}
