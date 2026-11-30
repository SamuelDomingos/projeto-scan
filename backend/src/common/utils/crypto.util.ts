import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

/** Gera um token opaco (refresh / csrf / api-key) em base64url. */
export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url")
}

/** Hash determinístico (SHA-256 em hex) para guardar tokens no banco. */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}

function decodeKey(base64Key: string): Buffer {
  const key = Buffer.from(base64Key, "base64")
  if (key.length !== 32) {
    throw new Error(
      "SECRETS_ENCRYPTION_KEY deve ter 32 bytes (base64). Gere com: openssl rand -base64 32",
    )
  }
  return key
}

/**
 * Cifra um valor com AES-256-GCM. Formato: `v1.<iv>.<tag>.<cipher>` (base64url).
 */
export function encryptSecret(plain: string, base64Key: string): string {
  const key = decodeKey(base64Key)
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".")
}

/** Decifra um valor produzido por {@link encryptSecret}. */
export function decryptSecret(payload: string, base64Key: string): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(".")
  if (version !== "v1" || !ivB64 || !tagB64 || !dataB64) {
    throw new Error("Payload cifrado inválido")
  }
  const key = decodeKey(base64Key)
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"))
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ])
  return decrypted.toString("utf8")
}
