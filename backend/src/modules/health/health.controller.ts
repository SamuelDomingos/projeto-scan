import {
  Controller,
  Get,
  ServiceUnavailableException,
} from "@nestjs/common"
import { ApiTags } from "@nestjs/swagger"

import { Public } from "../../common/decorators"
import { PrismaService } from "../prisma/prisma.service"
import { RedisService } from "../redis/redis.service"

const TIMEOUT_PROBE_MS = 3000

async function comTimeout(
  tarefa: Promise<unknown>,
  timeoutMs = TIMEOUT_PROBE_MS,
): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined
  try {
    await Promise.race([
      tarefa,
      new Promise<never>((_, rejeitar) => {
        timer = setTimeout(
          () => rejeitar(new Error("timeout")),
          timeoutMs,
        )
      }),
    ])
    return true
  } catch {
    return false
  } finally {
    if (timer) clearTimeout(timer)
  }
}

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** Liveness: processo de pé, sem depender de banco/cache. */
  @Public()
  @Get("live")
  live() {
    return { status: "ok", timestamp: new Date().toISOString() }
  }

  /** Readiness: 503 quando banco ou cache estão indisponíveis. */
  @Public()
  @Get("ready")
  async ready() {
    const [database, cache] = await Promise.all([
      comTimeout(this.prisma.$queryRaw`SELECT 1`),
      comTimeout(this.redis.ping()),
    ])

    if (!database || !cache) {
      throw new ServiceUnavailableException({
        status: "degraded",
        checks: {
          database: database ? "up" : "down",
          cache: cache ? "up" : "down",
        },
        timestamp: new Date().toISOString(),
      })
    }

    return {
      status: "ok",
      checks: { database: "up", cache: "up" },
      timestamp: new Date().toISOString(),
    }
  }

  @Public()
  @Get()
  async check() {
    const [database, cache] = await Promise.all([
      comTimeout(this.prisma.$queryRaw`SELECT 1`),
      comTimeout(this.redis.ping()),
    ])

    return {
      status: database && cache ? "ok" : "degraded",
      checks: {
        database: database ? "up" : "down",
        cache: cache ? "up" : "down",
      },
      timestamp: new Date().toISOString(),
    }
  }
}
