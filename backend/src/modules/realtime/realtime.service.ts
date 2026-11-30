import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import Redis from "ioredis"

export interface RealtimeHandlers {
  onMessage: (channel: string, message: string) => void
  onError?: (error: Error) => void
}

export interface RealtimeConnection {
  close(): Promise<void>
}

@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name)
  private readonly subscriber: Redis

  constructor(config: ConfigService) {
    this.subscriber = new Redis(config.getOrThrow<string>("redisUrl"), {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: false,
    })

    this.subscriber.on("error", (error: Error) => {
      this.logger.warn(`Redis subscriber: ${error.message}`)
    })
  }

  /**
   * Assina os canais em um cliente dedicado (duplicado) e devolve um handle
   * que fecha a assinatura e libera o cliente. Cada conexão SSE tem o seu.
   */
  async open(
    channels: string[],
    handlers: RealtimeHandlers
  ): Promise<RealtimeConnection> {
    const sub = this.subscriber.duplicate()
    let fechado = false

    const onMessage = (canal: string, mensagem: string): void => {
      handlers.onMessage(canal, mensagem)
    }
    const onError = (error: Error): void => {
      handlers.onError?.(error)
    }

    sub.on("message", onMessage)
    sub.on("error", onError)

    const close = async (): Promise<void> => {
      if (fechado) return
      fechado = true
      sub.removeListener("message", onMessage)
      sub.removeListener("error", onError)
      try {
        if (channels.length > 0) await sub.unsubscribe(...channels)
      } catch {
        // cliente já desconectado: nada a fazer
      }
      await sub.quit().catch(() => undefined)
    }

    if (channels.length > 0) {
      try {
        await sub.subscribe(...channels)
      } catch (error) {
        await close()
        throw error
      }
    }

    return { close }
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriber.quit().catch(() => undefined)
  }
}
