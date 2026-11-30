import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  sha256Hex,
} from "./crypto.util"

const CHAVE = Buffer.alloc(32, 7).toString("base64")

describe("crypto.util", () => {
  it("cifra e decifra de volta (roundtrip AES-256-GCM)", () => {
    const payload = encryptSecret("segredo-super-secreto", CHAVE)
    expect(payload.startsWith("v1.")).toBe(true)
    expect(payload).not.toContain("segredo-super-secreto")
    expect(decryptSecret(payload, CHAVE)).toBe("segredo-super-secreto")
  })

  it("falha ao decifrar com chave diferente", () => {
    const payload = encryptSecret("x", CHAVE)
    const outraChave = Buffer.alloc(32, 9).toString("base64")
    expect(() => decryptSecret(payload, outraChave)).toThrow()
  })

  it("rejeita chave com tamanho inválido", () => {
    const curta = Buffer.alloc(10).toString("base64")
    expect(() => encryptSecret("x", curta)).toThrow(/32 bytes/)
  })

  it("rejeita payload malformado", () => {
    expect(() => decryptSecret("nao-eh-valido", CHAVE)).toThrow()
  })

  it("sha256Hex é determinístico e tem 64 caracteres", () => {
    expect(sha256Hex("abc")).toBe(sha256Hex("abc"))
    expect(sha256Hex("abc")).toHaveLength(64)
    expect(sha256Hex("abc")).not.toBe(sha256Hex("abd"))
  })

  it("gera tokens opacos únicos", () => {
    expect(generateOpaqueToken()).not.toBe(generateOpaqueToken())
    expect(generateOpaqueToken().length).toBeGreaterThan(20)
  })
})
