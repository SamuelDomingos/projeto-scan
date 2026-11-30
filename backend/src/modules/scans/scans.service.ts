import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common"
import { InjectQueue } from "@nestjs/bullmq"
import { ConfigService } from "@nestjs/config"
import type { Queue } from "bullmq"
import type { Domain, Scan } from "@prisma/client"

import { normalizarDominio } from "../../common/utils/host.util"
import { normalizeIp } from "../../common/utils/ip.util"
import { Prisma } from "@prisma/client"
import { PrismaService } from "../prisma/prisma.service"
import { RedisService } from "../redis/redis.service"
import { CreateScanDto, ListScansQuery } from "./dto/create-scan.dto"
import { canalScan, FILA_SCANS } from "./scans.constants"
import { chaveAchado } from "./fingerprint"

/** Scan sem as senhas de teste: o que sai daqui é o que vira resposta HTTP. */
export type ScanPublica = Omit<Scan, "loginPass" | "loginPass2">

const SEVERIDADES = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"] as const
type Severidade = (typeof SEVERIDADES)[number]

/**
 * Teto de ativos devolvidos no detalhe do scan. Alvo grande passa de 12 mil
 * URLs; o detalhe é consultado a cada 1,5s e devolver tudo trava o navegador.
 * O grafo completo fica em `GET /v1/scans/:id/graph`.
 */
const LIMITE_ATIVOS_ESTRUTURAIS = 260
const LIMITE_ATIVOS_CONTEUDO = 140

/** Etapas pesadas que o worker usa como checkpoint de retomada. */
const STATUS_FINAIS = new Set(["COMPLETED", "FAILED", "CANCELLED"])

/**
 * Remove `loginPass` e `loginPass2` antes de devolver o scan. As senhas ficam
 * só no banco, para o worker usar no login autorizado; nenhuma rota as devolve.
 */
function semSenha<T extends { loginPass?: unknown; loginPass2?: unknown }>(
  scan: T,
): Omit<T, "loginPass" | "loginPass2"> {
  const { loginPass: _senha, loginPass2: _senha2, ...resto } = scan
  return resto
}

type EventoPublicado = {
  type: string
  step?: string | null
  message: string
  severity?: string | null
  metadata?: unknown
}

@Injectable()
export class ScansService {
  private readonly logger = new Logger(ScansService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
    @InjectQueue(FILA_SCANS) private readonly fila: Queue,
  ) {}

  private get proxies(): Record<string, string> {
    return this.config.get<Record<string, string>>("scan.proxies") ?? {}
  }

  /**
   * Resolve o domínio do scan: por id (conta do usuário) ou por hostname
   * (cria na conta quando ainda não existe, com autorização presumida pelo
   * aceite do scan). O hostname é normalizado (`www.` cai para o apex) para
   * não duplicar o domínio. Mantém a guarda de autorização nos dois caminhos.
   */
  private async resolverDominio(
    userId: string,
    dto: CreateScanDto,
  ): Promise<Domain> {
    const hostname = dto.domain ? normalizarDominio(dto.domain) : undefined

    if (!dto.domainId && !hostname) {
      throw new BadRequestException("Informe o domínio")
    }

    let dominio: Domain | null = null

    if (dto.domainId) {
      dominio = await this.prisma.domain.findFirst({
        where: { id: dto.domainId, userId },
      })
    } else if (hostname) {
      dominio = await this.prisma.domain.findUnique({
        where: { userId_name: { userId, name: hostname } },
      })

      if (!dominio) {
        dominio = await this.prisma.domain.create({
          data: {
            userId,
            name: hostname,
            authorizationConfirmed: true,
            authorizedAt: new Date(),
          },
        })
      }
    }

    if (!dominio) throw new NotFoundException("Domínio não encontrado")

    if (!dominio.authorizationConfirmed) {
      throw new ForbiddenException(
        "O domínio ainda não tem autorização confirmada.",
      )
    }

    return dominio
  }

  /**
   * Cria o scan e o enfileira. A confirmação de autorização é obrigatória e
   * gravada no registro (trilha de auditoria do alvo).
   */
  async create(
    userId: string,
    dto: CreateScanDto,
    ip: string | null,
  ): Promise<ScanPublica> {
    if (!dto.authorizationConfirmed) {
      throw new BadRequestException(
        "Confirme que possui autorização para testar este alvo.",
      )
    }

    const intensity = dto.intensity ?? "standard"
    const authorizationExploit = dto.authorizationExploit ?? false
    const scanType = dto.scanType ?? "both"
    const egress = (dto.egress ?? "direct").trim() || "direct"
    const profile = dto.profile ?? "DEEP"

    const loginUser = dto.loginUser?.trim() || null
    const loginPass = dto.loginPass?.trim() || null
    const loginUser2 = dto.loginUser2?.trim() || null
    const loginPass2 = dto.loginPass2?.trim() || null

    if ((loginUser === null) !== (loginPass === null)) {
      throw new BadRequestException(
        "Informe usuário e senha da conta de teste (ou nenhum dos dois).",
      )
    }
    if ((loginUser2 === null) !== (loginPass2 === null)) {
      throw new BadRequestException(
        "Informe usuário e senha da segunda conta (ou nenhum dos dois).",
      )
    }

    if (intensity === "aggressive" && authorizationExploit !== true) {
      throw new BadRequestException(
        "Testes ativos exigem confirmação explícita de autorização para exploração.",
      )
    }

    if (
      scanType === "active" &&
      (intensity !== "aggressive" || authorizationExploit !== true)
    ) {
      throw new BadRequestException(
        "Tipo `active` exige intensidade aggressive e autorização de exploração.",
      )
    }

    if (egress !== "direct" && !Object.hasOwn(this.proxies, egress)) {
      throw new BadRequestException("Rede de saída inválida.")
    }

    const dominio = await this.resolverDominio(userId, dto)

    // O alvo é o hostname digitado (www inclusa); o domínio agrupado é o apex.
    const target = (dto.target ?? dto.domain ?? dominio.name)
      .trim()
      .toLowerCase()

    const scan = await this.prisma.scan.create({
      data: {
        userId,
        domainId: dominio.id,
        label: dto.label?.trim() || null,
        target,
        profile,
        authorizationConfirmed: true,
        authorizedIp: normalizeIp(ip),
        intensity,
        authorizationExploit,
        authorizationBusinessLogic: dto.authorizationBusinessLogic ?? false,
        scanType,
        egress,
        loginUser,
        loginPass,
        loginUser2,
        loginPass2,
        goals: dto.goals?.length ? (dto.goals as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
        mode: this.config.get<string>("scan.mode") === "real" ? "REAL" : "LAB",
      },
    })

    await this.enfileirar(scan)
    return semSenha(scan)
  }

  /** pagina o histórico do usuário, com contagem de severidades por scan. */
  async list(userId: string, query: ListScansQuery) {
    const page = Math.max(1, Number(query.page ?? 1) || 1)
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20) || 20))

    const where = {
      userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.domainId ? { domainId: query.domainId } : {}),
    }

    const [total, items] = await this.prisma.$transaction([
      this.prisma.scan.count({ where }),
      this.prisma.scan.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          domain: { select: { id: true, name: true } },
          findings: { select: { severity: true } },
        },
      }),
    ])

    return {
      items: items.map((scan) =>
        semSenha({
          ...scan,
          findings: undefined,
          counts: this.contarSeveridades(scan.findings),
        }),
      ),
      total,
      page,
      limit,
    }
  }

  /** Opções de rede de saída: `direct` + proxies configurados (sem revelar URL). */
  egressOptions(): { options: Array<{ value: string; label: string; anonymous: boolean }> } {
    const options = [
      { value: "direct", label: "Direto (sem proxy)", anonymous: false },
    ]
    for (const nome of Object.keys(this.proxies)) {
      options.push({
        value: nome,
        label: `Proxy ${nome}`,
        anonymous: true,
      })
    }
    return { options }
  }

  async detail(userId: string, id: string) {
    const scan = await this.prisma.scan.findFirst({
      where: { id, userId },
      include: {
        domain: true,
        events: { orderBy: { createdAt: "asc" } },
        findings: { orderBy: [{ severity: "asc" }, { createdAt: "asc" }] },
        coverage: { orderBy: { technique: "asc" } },
        findingLinks: {
          include: {
            fromFinding: { select: { id: true, title: true, severity: true } },
            toFinding: { select: { id: true, title: true, severity: true } },
          },
        },
      },
    })
    if (!scan) throw new NotFoundException("Scan não encontrado")

    // Ativos em amostra: os tipos estruturais (poucos) e um recorte de
    // URL/ENDPOINT/PARAMETER. O total real vem em `assetTotals`; o grafo
    // completo está em `/graph`.
    const [estruturais, conteudo, porTipo] = await this.prisma.$transaction([
      this.prisma.asset.findMany({
        where: {
          scanId: id,
          type: {
            in: ["DOMAIN", "SUBDOMAIN", "IP", "PORT", "TECHNOLOGY", "SECRET"],
          },
        },
        orderBy: [{ type: "asc" }, { value: "asc" }],
        take: LIMITE_ATIVOS_ESTRUTURAIS,
      }),
      this.prisma.asset.findMany({
        where: { scanId: id, type: { in: ["URL", "ENDPOINT", "PARAMETER"] } },
        orderBy: [{ type: "asc" }, { value: "asc" }],
        take: LIMITE_ATIVOS_CONTEUDO,
      }),
      this.prisma.asset.groupBy({
        by: ["type"],
        where: { scanId: id },
        orderBy: { type: "asc" },
        _count: { _all: true },
      }),
    ])

    const assetTotals: Partial<Record<string, number>> = {}
    const contagemPorTipo = porTipo as Array<{
      type: string
      _count?: { _all?: number }
    }>
    for (const linha of contagemPorTipo) {
      assetTotals[linha.type] = linha._count?._all ?? 0
    }

    const totalAtivos = Object.values(assetTotals).reduce<number>(
      (soma, valor) => soma + (valor ?? 0),
      0,
    )
    const assets = [...estruturais, ...conteudo]
    const assetsTruncated = Math.max(0, totalAtivos - assets.length)

    // Compara com achados de scans anteriores do MESMO domínio: cada achado
    // deste scan ganha "novo" ou quantas vezes já apareceu antes.
    const anteriores = await this.prisma.finding.findMany({
      where: {
        scan: {
          domainId: scan.domainId,
          userId,
          createdAt: { lt: scan.createdAt },
        },
      },
      select: { tool: true, title: true, cwe: true, url: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    })

    const historico = new Map<
      string,
      { quantidade: number; primeiraEm: Date }
    >()
    for (const item of anteriores) {
      const chave = chaveAchado(item)
      const atual = historico.get(chave)
      if (!atual) {
        historico.set(chave, { quantidade: 1, primeiraEm: item.createdAt })
      } else {
        atual.quantidade += 1
      }
    }

    const findings = scan.findings.map((finding) => {
      const anterior = historico.get(chaveAchado(finding))
      return {
        ...finding,
        ehNovo: !anterior,
        ocorrenciasAnteriores: anterior?.quantidade ?? 0,
        primeiraOcorrencia: anterior?.primeiraEm?.toISOString() ?? null,
      }
    })

    return semSenha({
      ...scan,
      findings,
      assets,
      assetTotals,
      assetsTruncated,
    })
  }

  /** Grafo do scan: superfície completa, cobertura e arestas entre achados. */
  async graph(userId: string, id: string) {
    const scan = await this.prisma.scan.findFirst({
      where: { id, userId },
      select: { id: true },
    })
    if (!scan) throw new NotFoundException("Scan não encontrado")

    const [assets, coverage, links] = await this.prisma.$transaction([
      this.prisma.asset.findMany({
        where: { scanId: id },
        orderBy: [{ type: "asc" }, { value: "asc" }],
      }),
      this.prisma.coverage.findMany({
        where: { scanId: id },
        orderBy: { technique: "asc" },
      }),
      this.prisma.findingLink.findMany({
        where: { scanId: id },
        include: {
          fromFinding: { select: { id: true, title: true, severity: true } },
          toFinding: { select: { id: true, title: true, severity: true } },
        },
      }),
    ])

    return { assets, coverage, links }
  }

  /**
   * Cancela um scan em andamento. O worker consulta o status no banco entre
   * etapas (`checarCancelamento`), então a marcação basta para interromper.
   */
  async cancel(userId: string, id: string) {
    const scan = await this.prisma.scan.findFirst({
      where: { id, userId },
      select: { id: true, status: true },
    })
    if (!scan) throw new NotFoundException("Scan não encontrado")

    if (STATUS_FINAIS.has(scan.status)) {
      throw new BadRequestException("Scan já finalizado.")
    }

    await this.prisma.scan.update({
      where: { id },
      data: {
        status: "CANCELLED",
        finishedAt: new Date(),
        error: "Cancelado pela conta.",
      },
    })

    await this.registrarEvento(id, {
      type: "scan.cancelled",
      step: null,
      message: "Scan cancelado pela conta.",
      severity: "warn",
    })

    return { id, status: "CANCELLED" as const }
  }

  /**
   * Repete um scan que falhou/terminou. `restart` roda do zero; `resume`
   * reaproveita a superfície e pula as etapas pesadas já concluídas
   * (recon/OSINT/fingerprint/crawl/discovery/nuclei).
   */
  async retry(
    userId: string,
    id: string,
    mode: "restart" | "resume",
    ip: string | null,
  ): Promise<ScanPublica> {
    const original = await this.prisma.scan.findFirst({
      where: { id, userId },
    })
    if (!original) throw new NotFoundException("Scan não encontrado")

    if (!STATUS_FINAIS.has(original.status)) {
      throw new BadRequestException(
        "Aguarde o scan terminar antes de repetir.",
      )
    }

    if (mode === "resume" && !original.resumeFrom) {
      throw new BadRequestException(
        "Este scan não tem checkpoint de retomada; use `restart`.",
      )
    }

    const rotulo = `${original.label ?? original.target} · retry`.slice(0, 120)

    const novo = await this.prisma.scan.create({
      data: {
        userId,
        domainId: original.domainId,
        label: rotulo,
        target: original.target,
        profile: original.profile,
        authorizationConfirmed: true,
        authorizedIp: normalizeIp(ip),
        intensity: original.intensity,
        authorizationExploit: original.authorizationExploit,
        authorizationBusinessLogic: original.authorizationBusinessLogic,
        scanType: original.scanType,
        egress: original.egress,
        loginUser: original.loginUser,
        loginPass: original.loginPass,
        loginUser2: original.loginUser2,
        loginPass2: original.loginPass2,
        mode: original.mode,
        resumeFrom: mode === "resume" ? original.resumeFrom : null,
        resumeOf: mode === "resume" ? original.id : null,
      },
    })

    await this.enfileirar(novo)
    return semSenha(novo)
  }

  /** Enfileira o scan no BullMQ e avisa a tela que ele está na fila. */
  private async enfileirar(scan: Scan): Promise<void> {
    await this.fila.add(
      "scan",
      { scanId: scan.id, userId: scan.userId, target: scan.target },
      { attempts: 1, removeOnComplete: 100, removeOnFail: 500 },
    )

    await this.registrarEvento(scan.id, {
      type: "scan.queued",
      step: null,
      message: "Scan enfileirado. Aguardando worker.",
    })
  }

  /** Grava o evento no histórico e publica no canal SSE do scan. */
  private async registrarEvento(
    scanId: string,
    evento: EventoPublicado,
  ): Promise<void> {
    try {
      const criado = await this.prisma.scanEvent.create({
        data: {
          scanId,
          type: evento.type,
          step: evento.step ?? null,
          message: evento.message,
          severity: evento.severity ?? null,
          metadata: (evento.metadata ?? null) as never,
        },
      })

      await this.redis.client.publish(
        canalScan(scanId),
        JSON.stringify({
          id: criado.id,
          type: criado.type,
          step: criado.step,
          message: criado.message,
          severity: criado.severity,
          metadata: evento.metadata ?? null,
          createdAt: criado.createdAt,
        }),
      )
    } catch (erro) {
      // Evento é telemetria: falha aqui não pode impedir o scan de rodar.
      this.logger.warn(
        `Falha ao registrar evento ${evento.type} do scan ${scanId}: ${
          erro instanceof Error ? erro.message : "erro desconhecido"
        }`,
      )
    }
  }

  private contarSeveridades(
    findings: Array<{ severity: string }>,
  ): Record<Severidade, number> {
    const contagem: Record<Severidade, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
      INFO: 0,
    }

    for (const finding of findings) {
      const severidade = finding.severity.toUpperCase() as Severidade
      if (severidade in contagem) contagem[severidade] += 1
    }

    return contagem
  }
}
