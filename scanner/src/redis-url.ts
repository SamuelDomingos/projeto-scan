/** Converte `redis://[:senha@]host:porta[/db]` no formato do ioredis. */
export function parseRedisUrl(url: string): {
  host: string
  port: number
  username?: string
  password?: string
  db?: number
  tls?: Record<string, never>
} {
  const parsed = new URL(url)

  return {
    host: parsed.hostname || "localhost",
    port: Number(parsed.port || 6379),
    ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
    ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
    ...(parsed.pathname && parsed.pathname !== "/"
      ? { db: Number(parsed.pathname.slice(1)) }
      : {}),
    ...(parsed.protocol === "rediss:" ? { tls: {} } : {}),
  }
}
