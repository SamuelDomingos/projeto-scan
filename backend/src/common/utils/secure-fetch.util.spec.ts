import { lookup } from "node:dns/promises"

import { enderecoBloqueado, secureFetch } from "./secure-fetch.util"

jest.mock("node:dns/promises", () => ({
  lookup: jest.fn(),
}))

const lookupMock = lookup as unknown as jest.Mock

describe("enderecoBloqueado", () => {
  it.each([
    "127.0.0.1",
    "10.0.0.5",
    "100.64.1.1",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "0.0.0.0",
    "224.0.0.1",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:192.168.0.1",
  ])("bloqueia %s", (ip) => {
    expect(enderecoBloqueado(ip)).toBe(true)
  })

  it.each(["8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"])(
    "permite %s",
    (ip) => {
      expect(enderecoBloqueado(ip)).toBe(false)
    },
  )

  it("bloqueia endereços que não são IP", () => {
    expect(enderecoBloqueado("not-an-ip")).toBe(true)
  })
})

describe("secureFetch", () => {
  const fetchImpl = jest.fn().mockResolvedValue(new Response("ok"))

  beforeEach(() => {
    fetchImpl.mockClear()
    lookupMock.mockReset()
    lookupMock.mockResolvedValue([{ address: "93.184.216.34", family: 4 }])
  })

  it("rejeita esquemas fora de http/https", async () => {
    await expect(secureFetch("ftp://example.com/a")).rejects.toThrow(
      "Esquema não permitido",
    )
    await expect(secureFetch("file:///etc/passwd")).rejects.toThrow(
      "Esquema não permitido",
    )
  })

  it("rejeita URLs com credenciais embutidas", async () => {
    await expect(
      secureFetch("https://user:pass@example.com/a"),
    ).rejects.toThrow("credenciais")
  })

  it.each([
    "http://localhost/x",
    "http://metadata.google.internal/computeMetadata/v1/",
    "http://foo.local/x",
    "http://foo.internal/x",
  ])("bloqueia host %s", async (url) => {
    await expect(secureFetch(url)).rejects.toThrow("bloqueado")
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it.each([
    "http://127.0.0.1/x",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.1.2.3/x",
    "http://[::1]/x",
  ])("bloqueia endereço privado %s sem tocar na rede", async (url) => {
    await expect(secureFetch(url, { fetchImpl })).rejects.toThrow("bloqueado")
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it("resolve o DNS e bloqueia host que aponta para endereço privado", async () => {
    lookupMock.mockResolvedValue([{ address: "127.0.0.1", family: 4 }])

    await expect(
      secureFetch("http://rebind.example.com/x", { fetchImpl }),
    ).rejects.toThrow("privado")
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it("faz a requisição sem seguir redirects", async () => {
    const response = await secureFetch("https://example.com/api", {
      fetchImpl,
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    })

    expect(response.status).toBe(200)
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://example.com/api",
      expect.objectContaining({
        method: "POST",
        redirect: "manual",
        signal: expect.any(AbortSignal),
      }),
    )
  })

  it("permite endereço público via IP literal", async () => {
    await expect(
      secureFetch("http://93.184.216.34/x", { fetchImpl }),
    ).resolves.toBeInstanceOf(Response)
  })
})
