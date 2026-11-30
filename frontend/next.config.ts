import type { NextConfig } from "next"

const producao = process.env.NODE_ENV === "production"

/**
 * Baseline de CSP compatível com o App Router sem nonce (páginas continuam
 * estáticas). `'unsafe-inline'` é necessário para os scripts de bootstrap do
 * Next e para estilos inline de Radix/sonner; `'unsafe-eval'` só em
 * desenvolvimento, onde o React usa `eval` para depuração e o HMR usa
 * WebSocket.
 */
function csp(): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${producao ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "font-src 'self' data:",
    `connect-src 'self'${producao ? "" : " ws: wss:"}`,
    "media-src 'self' blob: https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    ...(producao ? ["upgrade-insecure-requests"] : []),
  ].join("; ")
}

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "Content-Security-Policy", value: csp() },
  ...(producao
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]
    : []),
]

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ]
  },
}

export default nextConfig
