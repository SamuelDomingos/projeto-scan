import { NextResponse, type NextRequest } from "next/server"

import { API_URL } from "@/lib/api/server/config"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Contexto = { params: Promise<{ path: string[] }> }

const METODOS_COM_CORPO = new Set(["POST", "PUT", "PATCH", "DELETE"])
const CABECALHOS_REPASSADOS = [
  "cookie",
  "content-type",
  "accept",
  "x-csrf-token",
  "user-agent",
]

/**
 * Proxy same-origin: encaminha `/api/*` para o backend (`API_URL`), repassando
 * cookies/headers e o corpo. Assim os cookies httpOnly ficam no domínio do
 * frontend e o navegador não precisa falar direto com a API (sem CORS).
 */
async function encaminhar(
  request: NextRequest,
  contexto: Contexto
): Promise<Response> {
  const { path } = await contexto.params
  const destino = `${API_URL}/${path.join("/")}${request.nextUrl.search}`

  const headers = new Headers()
  for (const nome of CABECALHOS_REPASSADOS) {
    const valor = request.headers.get(nome)
    if (valor) headers.set(nome, valor)
  }

  // Preserva o IP do cliente para o rate limit/auditoria do backend.
  const ipEncaminhado =
    request.headers.get("x-forwarded-for") ??
    request.headers.get("x-real-ip")
  if (ipEncaminhado) headers.set("x-forwarded-for", ipEncaminhado)
  headers.set(
    "x-forwarded-proto",
    request.nextUrl.protocol.replace(":", ""),
  )

  const corpo = METODOS_COM_CORPO.has(request.method)
    ? await request.arrayBuffer()
    : undefined

  // SSE (/v1/events) é um stream longo: sem timeout próprio, mas cancelado
  // quando o cliente desconecta (request.signal).
  const ehStream = path.join("/") === "v1/events"

  let resposta: Response
  try {
    const controller = new AbortController()
    const timeout = ehStream
      ? null
      : setTimeout(() => controller.abort(), 30_000)

    request.signal.addEventListener("abort", () => controller.abort())

    try {
      resposta = await fetch(destino, {
        method: request.method,
        headers,
        body: corpo && corpo.byteLength > 0 ? corpo : undefined,
        redirect: "manual",
        cache: "no-store",
        signal: controller.signal,
      })
    } finally {
      if (timeout) clearTimeout(timeout)
    }
  } catch {
    // Backend fora do ar / inacessível: devolve 503 tratado em vez de estourar.
    return NextResponse.json(
      {
        statusCode: 503,
        error: "Service Unavailable",
        message: "API indisponível",
        detail:
          "Não foi possível conectar à API. Verifique se o backend está rodando (npm run start:dev em backend/).",
      },
      { status: 503 }
    )
  }

  const saida = new Headers()
  resposta.headers.forEach((valor, chave) => {
    if (chave.toLowerCase() !== "set-cookie") saida.set(chave, valor)
  })

  // Repassa os Set-Cookie ajustando Domain e Path:
  // - remove Domain (vira host-only do frontend);
  // - prefixa Path com /api quando o backend escopa em /v1 (ex.: refresh).
  const cookies = resposta.headers.getSetCookie?.() ?? []
  for (const cookie of cookies) {
    const ajustado = cookie
      .replace(/;\s*domain=[^;]+/gi, "")
      .replace(/;\s*path=([^;]*)/gi, (_todo, caminho: string) =>
        caminho.startsWith("/v1")
          ? `; Path=/api${caminho}`
          : `; Path=${caminho}`
      )
    saida.append("set-cookie", ajustado)
  }

  // Refresh recusado = sessão morta: limpa os cookies aqui (o backend não os
  // limpa nesse caso). Sem isso o proxy (proxy.ts) seguiria achando que há
  // sessão e o usuário nunca chegaria à tela de login. As variantes de Path
  // cobrem tanto os cookies atuais (refresh em /api/v1/auth) quanto cópias
  // antigas/remanescentes em /.
  const sessaoMorta =
    resposta.status === 401 && path.join("/") === "v1/auth/refresh"
  if (sessaoMorta) {
    const expirado = "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
    const limpar = (nome: string, caminho: string, httpOnly: boolean) =>
      saida.append(
        "set-cookie",
        `${nome}=; Path=${caminho}; ${expirado}${
          httpOnly ? "; HttpOnly" : ""
        }; SameSite=Lax`
      )

    limpar("access_token", "/", true)
    limpar("refresh_token", "/", true)
    limpar("refresh_token", "/api/v1/auth", true)
    limpar("csrf_token", "/", false)
    limpar("csrf_token", "/api/v1/auth", false)
  }

  return new NextResponse(resposta.body, {
    status: resposta.status,
    headers: saida,
  })
}

export const GET = (request: NextRequest, contexto: Contexto) =>
  encaminhar(request, contexto)
export const POST = (request: NextRequest, contexto: Contexto) =>
  encaminhar(request, contexto)
export const PUT = (request: NextRequest, contexto: Contexto) =>
  encaminhar(request, contexto)
export const PATCH = (request: NextRequest, contexto: Contexto) =>
  encaminhar(request, contexto)
export const DELETE = (request: NextRequest, contexto: Contexto) =>
  encaminhar(request, contexto)
export const OPTIONS = (request: NextRequest, contexto: Contexto) =>
  encaminhar(request, contexto)
