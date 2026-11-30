import { Injectable } from "@nestjs/common"
import { Prisma } from "@prisma/client"

import { PrismaService } from "../prisma/prisma.service"

const DIA_MS = 24 * 60 * 60 * 1000
const DIAS_JANELA = 30

@Injectable()
export class MetricsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string) {
    const desde = new Date(Date.now() - DIAS_JANELA * DIA_MS)

    const [totalScans, porStatus, porSeveridade, dominios, scoreAvg, porDia] =
      await this.prisma.$transaction([
        this.prisma.scan.count({ where: { userId } }),
        this.prisma.scan.groupBy({
          by: ["status"],
          where: { userId },
          orderBy: { status: "asc" },
          _count: { _all: true },
        }),
        this.prisma.finding.groupBy({
          by: ["severity"],
          where: { scan: { userId } },
          orderBy: { severity: "asc" },
          _count: { _all: true },
        }),
        this.prisma.domain.count({ where: { userId } }),
        this.prisma.scan.aggregate({
          where: { userId, score: { not: null } },
          _avg: { score: true },
        }),
        this.prisma.$queryRaw<
          { dia: Date; total: bigint }[]
        >(Prisma.sql`
          SELECT date_trunc('day', "createdAt") AS dia, COUNT(*)::bigint AS total
          FROM scans
          WHERE "userId" = ${userId}::uuid AND "createdAt" >= ${desde}
          GROUP BY 1
          ORDER BY 1
        `),
      ])

    const statusMap: Record<string, number> = {
      QUEUED: 0,
      RUNNING: 0,
      COMPLETED: 0,
      FAILED: 0,
      CANCELLED: 0,
    }
    for (const row of porStatus as { status: string; _count: { _all: number } }[]) {
      statusMap[row.status] = row._count._all
    }

    const severityMap: Record<string, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
      INFO: 0,
    }
    for (const row of porSeveridade as {
      severity: string
      _count: { _all: number }
    }[]) {
      severityMap[row.severity] = row._count._all
    }

    const scansPorDia = preencherJanela(porDia, desde)

    return {
      totalScans,
      totalDomains: dominios,
      scansByStatus: statusMap,
      findingsBySeverity: severityMap,
      averageScore: Math.round(scoreAvg._avg.score ?? 0),
      scansPerDay: scansPorDia,
    }
  }
}

/** Completa os dias sem scan com 0 para o gráfico não ter buracos. */
function preencherJanela(
  rows: { dia: Date; total: bigint }[],
  desde: Date,
): { date: string; total: number }[] {
  const porDia = new Map<string, number>()
  for (const row of rows) {
    porDia.set(row.dia.toISOString().slice(0, 10), Number(row.total))
  }

  const saida: { date: string; total: number }[] = []
  for (let i = 0; i < DIAS_JANELA; i++) {
    const data = new Date(desde.getTime() + i * DIA_MS)
    const chave = data.toISOString().slice(0, 10)
    saida.push({ date: chave, total: porDia.get(chave) ?? 0 })
  }
  return saida
}
