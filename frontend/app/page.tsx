import { redirect } from "next/navigation"

/** Entrada do app: quem não tem sessão cai no /auth pelo proxy. */
export default function HomePage() {
  redirect("/meus-scans")
}
