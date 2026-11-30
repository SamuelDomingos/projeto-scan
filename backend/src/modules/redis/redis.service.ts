import { Injectable, OnModuleDestroy } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import Redis from "ioredis"

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis

  constructor(config: ConfigService) {
    const url = config.getOrThrow<string>("redisUrl")
    this.client = new Redis(url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: false,
    })
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit()
  }

  async ping(): Promise<boolean> {
    try {
      return (await this.client.ping()) === "PONG"
    } catch {
      return false
    }
  }
}
