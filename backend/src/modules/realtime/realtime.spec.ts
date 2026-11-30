import { BadRequestException, ForbiddenException } from "@nestjs/common"
import type { Request, Response } from "express"

import type { AuthUser } from "../../common/types/auth-user"
import {
  assertCanaisDoUsuario,
  MAX_CANAIS,
  parseChannels,
} from "./realtime.channels"
import { RealtimeController } from "./realtime.controller"
import type { RealtimeService } from "./realtime.service"

describe("parseChannels", () => {
  it("retorna lista vazia quando o parâmetro está ausente", () => {
    expect(parseChannels(undefined)).toEqual([])
    expect(parseChannels()).toEqual([])
  })

  it("retorna lista vazia para string vazia ou só vírgulas/espaços", () => {
    expect(parseChannels("")).toEqual([])
    expect(parseChannels("   ")).toEqual([])
    expect(parseChannels(", ,")).toEqual([])
  })

  it("aceita um canal válido", () => {
    expect(parseChannels("scan:abc123")).toEqual(["scan:abc123"])
  })

  it("aceita todos os prefixos permitidos", () => {
    expect(parseChannels("scan:1,user:7")).toEqual(["scan:1", "user:7"])
  })

  it("aceita o canal pessoal com id no formato uuid", () => {
    const canal = "user:3f2504e0-4f89-11d3-9a0c-0305e82c3301"
    expect(parseChannels(canal)).toEqual([canal])
  })

  it("aceita o subcanal de eventos do scan", () => {
    expect(parseChannels("scan:abc:events")).toEqual(["scan:abc:events"])
  })

  it("rejeita mais de um subcanal", () => {
    expect(() => parseChannels("scan:a:b:c")).toThrow(BadRequestException)
  })

  it("aceita sufixos com hífen e underscore", () => {
    expect(parseChannels("scan:abc-def_123")).toEqual(["scan:abc-def_123"])
  })

  it("remove duplicados preservando a ordem", () => {
    expect(parseChannels("scan:a,scan:b,scan:a,user:c,scan:b")).toEqual([
      "scan:a",
      "scan:b",
      "user:c",
    ])
  })

  it("remove espaços em volta de cada canal", () => {
    expect(parseChannels(" scan:a , user:b ")).toEqual(["scan:a", "user:b"])
  })

  it("rejeita prefixo não permitido", () => {
    expect(() => parseChannels("chat:abc")).toThrow(BadRequestException)
  })

  it("rejeita canal sem prefixo ou sem sufixo", () => {
    expect(() => parseChannels("scan")).toThrow(BadRequestException)
    expect(() => parseChannels("scan:")).toThrow(BadRequestException)
  })

  it("rejeita sufixo com caracteres inválidos", () => {
    expect(() => parseChannels("scan:abc def")).toThrow(BadRequestException)
    expect(() => parseChannels("scan:abc/def")).toThrow(BadRequestException)
    expect(() => parseChannels("scan:ábc")).toThrow(BadRequestException)
  })

  it(`rejeita mais de ${MAX_CANAIS} canais`, () => {
    const canais = Array.from(
      { length: MAX_CANAIS + 1 },
      (_, indice) => `scan:${indice}`
    ).join(",")
    expect(() => parseChannels(canais)).toThrow(BadRequestException)
  })

  it("permite exatamente o máximo de canais", () => {
    const canais = Array.from(
      { length: MAX_CANAIS },
      (_, indice) => `scan:${indice}`
    )
    expect(parseChannels(canais.join(","))).toHaveLength(MAX_CANAIS)
  })
})

describe("assertCanaisDoUsuario", () => {
  it("aceita o canal do próprio usuário", () => {
    expect(() => assertCanaisDoUsuario(["user:user-1"], "user-1")).not.toThrow()
  })

  it("ignora canais que não são de usuário", () => {
    expect(() => assertCanaisDoUsuario(["scan:abc"], "user-1")).not.toThrow()
  })

  it("rejeita o canal de outro usuário", () => {
    expect(() => assertCanaisDoUsuario(["user:user-2"], "user-1")).toThrow(
      ForbiddenException
    )
  })

  it("rejeita canal de usuário quando não há sessão", () => {
    expect(() => assertCanaisDoUsuario(["user:user-1"])).toThrow(
      ForbiddenException
    )
  })
})

describe("RealtimeController", () => {
  function criarController() {
    const realtime = { open: jest.fn() }
    const prisma = {
      scan: { findFirst: jest.fn().mockResolvedValue({ id: "1" }) },
    }

    const controller = new RealtimeController(
      realtime as unknown as RealtimeService,
      prisma as never
    )
    return { controller, realtime }
  }

  const res = {} as Response
  const req = {} as Request

  it("rejeita a assinatura do canal de outro usuário antes de abrir o stream", async () => {
    const { controller, realtime } = criarController()
    const user: AuthUser = {
      id: "user-1",
      email: "user@scan.local",
      role: "MEMBER",
    }

    await expect(
      controller.stream(user, "user:user-2", req, res)
    ).rejects.toThrow(ForbiddenException)
    expect(realtime.open).not.toHaveBeenCalled()
  })
})
