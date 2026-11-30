import { Controller, Get, Query, Req, Res } from "@nestjs/common"
import { ForbiddenException } from "@nestjs/common"
import type { Request, Response } from "express"

import { CurrentUser } from "../../common/decorators"
import type { AuthUser } from "../../common/types/auth-user"
import { PrismaService } from "../prisma/prisma.service"
import { assertCanaisDoUsuario, parseChannels } from "./realtime.channels"
import { RealtimeConnection, RealtimeService } from "./realtime.service"

const INTERVALO_HEARTBEAT_MS = 15_000

@Controller("events")
export class RealtimeController {
  constructor(
    private readonly realtime: RealtimeService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Cada canal carrega um id de recurso. Sem checar o dono, um usuário
   * autenticado assinaria `room:<uuid>` de outra conta. Prefixos sem recurso
   * mapeado são recusados.
   */
  private async autorizarCanais(
    userId: string,
    canais: string[],
  ): Promise<void> {
    for (const canal of canais) {
      const [prefixo, id] = canal.split(":")
      let dono = false

      switch (prefixo) {
        case "scan":
          dono = Boolean(
            await this.prisma.scan.findFirst({
              where: { id, userId },
              select: { id: true },
            }),
          )
          break
        case "user":
          dono = id === userId
          break
        default:
          dono = false
      }

      if (!dono) {
        throw new ForbiddenException("Canal de eventos não pertence à sessão.")
      }
    }
  }

  @Get()
  async stream(
    @CurrentUser() user: AuthUser | undefined,
    @Query("channels") channels: string | undefined,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const canais = parseChannels(channels)
    assertCanaisDoUsuario(canais, user?.id)
    if (!user) throw new ForbiddenException("Sessão obrigatória")
    await this.autorizarCanais(user.id, canais)

    res.status(200)
    res.setHeader("Content-Type", "text/event-stream")
    res.setHeader("Cache-Control", "no-cache, no-transform")
    res.setHeader("Connection", "keep-alive")
    res.setHeader("X-Accel-Buffering", "no")
    res.flushHeaders()

    let conexao: RealtimeConnection | undefined
    let encerrado = false

    const heartbeat = setInterval(() => {
      if (!encerrado) res.write(": ping\n\n")
    }, INTERVALO_HEARTBEAT_MS)

    const encerrar = async (): Promise<void> => {
      if (encerrado) return
      encerrado = true
      clearInterval(heartbeat)
      await conexao?.close()
      conexao = undefined
      if (!res.writableEnded) res.end()
    }

    req.on("close", () => {
      void encerrar()
    })

    try {
      conexao = await this.realtime.open(canais, {
        onMessage: (_canal, mensagem) => {
          if (!encerrado) res.write(`data: ${mensagem}\n\n`)
        },
        onError: (erro) => {
          if (encerrado) return
          res.write(
            `event: error\ndata: ${JSON.stringify({ message: erro.message })}\n\n`
          )
          void encerrar()
        },
      })

      if (encerrado) await conexao.close()
    } catch (erro) {
      const mensagem =
        erro instanceof Error ? erro.message : "Falha ao assinar eventos"
      if (!encerrado) {
        res.write(
          `event: error\ndata: ${JSON.stringify({ message: mensagem })}\n\n`
        )
      }
      await encerrar()
    }
  }
}
