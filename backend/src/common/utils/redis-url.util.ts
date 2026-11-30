import type { RedisOptions } from "ioredis"

/**
 * Converte uma URL de Redis/Valkey em opções de conexão (usado pelo BullMQ,
 * que não aceita a URL diretamente no objeto de conexão).
 */
export function parseRedisUrl(url: string): RedisOptions {
  const parsed = new URL(url)
  const dbPath = parsed.pathname.replace("/", "")
  return {
    host: parsed.hostname,
    port: parsed.port ? parseInt(parsed.port, 10) : 6379,
    username: parsed.username || undefined,
    password: parsed.password || undefined,
    db: dbPath ? parseInt(dbPath, 10) : undefined,
    ...(parsed.protocol === "rediss:" ? { tls: {} } : {}),
  }
}
