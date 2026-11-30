import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Logo } from "@/components/logo"

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <Logo className="size-10" />

      <div className="flex flex-col gap-2">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
          404
        </p>
        <h1 className="font-heading text-3xl font-semibold tracking-wide uppercase">
          Página não encontrada
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          O endereço não existe ou foi movido. Volte para o início ou entre na
          sua conta para continuar.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild>
          <Link href="/">Ir para o início</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/auth">Entrar</Link>
        </Button>
      </div>
    </main>
  )
}

export const metadata = {
  title: "Página não encontrada",
  robots: { index: false, follow: false },
}
