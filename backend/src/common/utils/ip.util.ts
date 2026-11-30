/** Normaliza o IP lido do request (remove o prefixo IPv4-mapped do IPv6). */
export function normalizeIp(ip: string | null | undefined): string | null {
  const trimmed = ip?.trim()
  if (!trimmed) return null
  return trimmed.replace(/^::ffff:/i, "")
}
