import { NextResponse, type NextRequest } from "next/server"

import { PRIVATE_ROUTES } from "@/components/seo/site"
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/api/server/config"

/** Rotas públicas (não exigem sessão). */
const ROTAS_PUBLICAS = ["/", "/auth"]

/** Rotas que expulsam quem já está autenticado para o app. */
const ROTAS_SO_DESLOGADO = ["/", "/auth"]

/** Para onde vai quem está autenticado e cai numa rota de login. */
const ENTRADA_DO_APP = "/meus-scans"

function combina(pathname: string, rotas: string[]): boolean {
  return rotas.some(
    (rota) => pathname === rota || pathname.startsWith(`${rota}/`),
  )
}

function ePublica(pathname: string): boolean {
  return combina(pathname, ROTAS_PUBLICAS)
}

function redirecionaSeAutenticado(pathname: string): boolean {
  return combina(pathname, ROTAS_SO_DESLOGADO)
}

/**
 * Proxy (antigo middleware no Next 16). Roteamento de sessão feito aqui:
 * - sem sessão em rota privada -> sempre para a tela de login (/auth);
 * - com sessão em / ou /auth -> sai para o app (/meus-scans).
 * A validação real continua no backend; aqui é UX/roteamento.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl

  // Só considera sessão ativa quando existe access token. Ter apenas o
  // refresh token (expirado/órfão) criava loop: /auth -> app -> 401 -> /auth.
  const autenticado = Boolean(request.cookies.get(ACCESS_COOKIE))

  if (autenticado) {
    if (redirecionaSeAutenticado(pathname)) {
      return NextResponse.redirect(new URL(ENTRADA_DO_APP, request.url))
    }
    return NextResponse.next()
  }

  if (ePublica(pathname)) {
    return NextResponse.next()
  }

  // Rota desconhecida: deixa o Next responder 404 em vez de mandar para /auth.
  if (!combina(pathname, PRIVATE_ROUTES)) {
    return NextResponse.next()
  }

  const url = new URL("/auth", request.url)
  url.searchParams.set("redirect", pathname)
  return NextResponse.redirect(url)
}

export const config = {
  // Ignora /api, arquivos estáticos do Next e arquivos com extensão.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
}
