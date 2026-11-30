import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common"
import type { Domain } from "@prisma/client"

import { PrismaService } from "../prisma/prisma.service"
import { normalizarDominio } from "../../common/utils/host.util"
import { chaveAchado } from "../scans/fingerprint"
import type { CreateDomainDto, UpdateDomainDto } from "./domains.controller"

@Injectable()
export class DomainsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.domain.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { scans: true } },
        scans: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true, createdAt: true },
        },
      },
    })
  }

  async create(userId: string, dto: CreateDomainDto): Promise<Domain> {
    const name = normalizarDominio(dto.name)
    const existe = await this.prisma.domain.findUnique({
      where: { userId_name: { userId, name } },
    })
    if (existe) throw new ConflictException("Domínio já cadastrado")

    return this.prisma.domain.create({
      data: {
        userId,
        name,
        description: dto.description,
        authorizationConfirmed: dto.authorizationConfirmed,
        authorizedAt: dto.authorizationConfirmed ? new Date() : null,
      },
    })
  }

  /** Detalhe do domínio: "memória do alvo" com scans e contagem por severidade. */
  async detail(userId: string, id: string) {
    const dominio = await this.prisma.domain.findFirst({
      where: { id, userId },
      include: { _count: { select: { scans: true } } },
    })
    if (!dominio) throw new NotFoundException("Domínio não encontrado")

    const [scans, porSeveridadeBruta, porScanBruta, porAtivoBruto, tecnologias, achados, ativos] =
      await this.prisma.$transaction([
        this.prisma.scan.findMany({
          where: { domainId: id, userId },
          orderBy: { createdAt: "desc" },
          take: 30,
          include: {
            domain: { select: { id: true, name: true } },
            _count: { select: { findings: true } },
          },
        }),
        this.prisma.finding.groupBy({
          by: ["severity"],
          where: { scan: { domainId: id, userId } },
          orderBy: { severity: "asc" },
          _count: { _all: true },
        }),
        this.prisma.finding.groupBy({
          by: ["scanId", "severity"],
          where: { scan: { domainId: id, userId } },
          orderBy: [{ scanId: "asc" }, { severity: "asc" }],
          _count: { _all: true },
        }),
        this.prisma.asset.groupBy({
          by: ["type"],
          where: { scan: { domainId: id, userId } },
          orderBy: { type: "asc" },
          _count: { _all: true },
        }),
        this.prisma.asset.findMany({
          where: { scan: { domainId: id, userId }, type: "TECHNOLOGY" },
          select: { value: true },
          distinct: ["value"],
          take: 30,
        }),
        this.prisma.finding.findMany({
          where: { scan: { domainId: id, userId } },
          orderBy: [{ severity: "asc" }, { createdAt: "desc" }],
          take: 100,
          select: {
            id: true,
            title: true,
            severity: true,
            status: true,
            tool: true,
            cwe: true,
            url: true,
            asset: true,
            description: true,
            evidence: true,
            reproduction: true,
            remediation: true,
            aiPrompt: true,
            scanId: true,
            createdAt: true,
            scan: { select: { label: true, target: true } },
          },
        }),
        this.prisma.asset.findMany({
          where: { scan: { domainId: id, userId } },
          orderBy: { createdAt: "desc" },
          take: 300,
          select: {
            id: true,
            parentId: true,
            type: true,
            value: true,
            metadata: true,
            createdAt: true,
          },
        }),
      ])

    const porSeveridade = porSeveridadeBruta as Array<{
      severity: string
      _count: { _all: number }
    }>
    const porScan = porScanBruta as Array<{
      scanId: string
      severity: string
      _count: { _all: number }
    }>
    const porAtivo = porAtivoBruto as Array<{
      type: string
      _count: { _all: number }
    }>

    const contagemPorScan = new Map<string, Record<string, number>>()
    for (const linha of porScan) {
      const atual = contagemPorScan.get(linha.scanId) ?? {}
      atual[linha.severity] = linha._count._all
      contagemPorScan.set(linha.scanId, atual)
    }

    const contagemAtivos: Record<string, number> = {}
    for (const linha of porAtivo) {
      contagemAtivos[linha.type] = linha._count._all
    }

    const achadosAgrupados = new Map<string, (typeof achados)[number] & {
      ocorrencias: number
      datas: string[]
      scanIds: string[]
    }>()

    const ordemSeveridade: Record<string, number> = {
      CRITICAL: 5,
      HIGH: 4,
      MEDIUM: 3,
      LOW: 2,
      INFO: 1,
    }

    for (const achado of achados) {
      const chave = chaveAchado(achado)

      const atual = achadosAgrupados.get(chave)
      if (!atual) {
        achadosAgrupados.set(chave, {
          ...achado,
          datas: [achado.createdAt.toISOString()],
          scanIds: [achado.scanId],
          ocorrencias: 1,
        })
        continue
      }

      atual.ocorrencias += 1
      atual.datas.push(achado.createdAt.toISOString())
      if (!atual.scanIds.includes(achado.scanId)) atual.scanIds.push(achado.scanId)
      if (
        (ordemSeveridade[achado.severity] ?? 0) >
        (ordemSeveridade[atual.severity] ?? 0)
      ) {
        atual.severity = achado.severity
      }
    }

    const achadosUnicos = [...achadosAgrupados.values()].sort(
      (a, b) =>
        (ordemSeveridade[b.severity] ?? 0) - (ordemSeveridade[a.severity] ?? 0) ||
        (b.datas[b.datas.length - 1] ?? "").localeCompare(
          a.datas[a.datas.length - 1] ?? ""
        )
    )

    return {
      ...dominio,
      scans: scans.map((scan) => ({
        ...scan,
        counts: contagemPorScan.get(scan.id) ?? {
          CRITICAL: 0,
          HIGH: 0,
          MEDIUM: 0,
          LOW: 0,
          INFO: 0,
        },
      })),
      severidades: Object.fromEntries(
        porSeveridade.map((linha) => [linha.severity, linha._count._all]),
      ),
      superficie: {
        urls: contagemAtivos.URL ?? 0,
        endpoints: contagemAtivos.ENDPOINT ?? 0,
        parametros: contagemAtivos.PARAMETER ?? 0,
        portas: contagemAtivos.PORT ?? 0,
        tecnologias: tecnologias.map((item) => item.value).slice(0, 20),
      },
      achados: achadosUnicos,
      totalOcorrencias: achados.length,
      assets: ativos,
    }
  }

  async update(userId: string, id: string, dto: UpdateDomainDto): Promise<Domain> {
    const dominio = await this.prisma.domain.findFirst({
      where: { id, userId },
    })
    if (!dominio) throw new NotFoundException("Domínio não encontrado")

    return this.prisma.domain.update({
      where: { id },
      data: {
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.authorizationConfirmed !== undefined
          ? {
              authorizationConfirmed: dto.authorizationConfirmed,
              authorizedAt: dto.authorizationConfirmed
                ? (dominio.authorizedAt ?? new Date())
                : null,
            }
          : {}),
      },
    })
  }

  async remove(userId: string, id: string): Promise<void> {
    const dominio = await this.prisma.domain.findFirst({
      where: { id, userId },
      select: { id: true },
    })
    if (!dominio) throw new NotFoundException("Domínio não encontrado")
    await this.prisma.domain.delete({ where: { id } })
  }
}
