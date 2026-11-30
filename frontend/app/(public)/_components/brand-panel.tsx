import {
  Crosshair,
  Globe,
  Network,
  Radar,
  ShieldAlert,
  Terminal,
} from "lucide-react"

import { Logo } from "@/components/logo"

const ICONES_ORBITA = [Radar, Globe, Network, Terminal, ShieldAlert, Crosshair]

/**
 * Painel de marca (lado direito) da tela de login: fundo profundo da marca
 * com grade, ondas sonar e uma órbita de ícones técnicos girando ao redor da
 * logo (referência: componentes de auth do 21st.dev).
 */
export function BrandPanel() {
  return (
    <div className="relative hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:items-center lg:justify-center">
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/10 to-black/60"
      />

      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to right, #fff 0 1px, transparent 1px 56px), repeating-linear-gradient(to bottom, #fff 0 1px, transparent 1px 56px)",
        }}
      />

      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 34%, rgba(255,255,255,0.16), transparent 58%)",
        }}
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-8 px-10 text-center">
        <div className="relative size-[22rem]">
          {/* Ondas sonar */}
          {[0, 1.6, 3.2, 4.8].map((atraso) => (
            <span
              key={atraso}
              className="absolute top-1/2 left-1/2 -mt-[13rem] -ml-[13rem] size-[26rem] animate-[auth-ripple_6.4s_ease-out_infinite] rounded-full border border-white/15 motion-reduce:animate-none"
              style={{ animationDelay: `${atraso}s` }}
            />
          ))}

          {/* Órbita de ícones técnicos */}
          <div className="absolute inset-0 animate-[auth-orbit_64s_linear_infinite] motion-reduce:animate-none">
            {ICONES_ORBITA.map((Icone, indice) => (
              <span
                key={indice}
                className="absolute top-1/2 left-1/2 -mt-6 -ml-6 size-12"
                style={{
                  transform: `rotate(${indice * 60}deg) translate(9.25rem) rotate(${indice * -60}deg)`,
                }}
              >
                <span className="flex size-12 animate-[auth-orbit-reverse_64s_linear_infinite] items-center justify-center border border-white/25 bg-white/10 backdrop-blur-sm motion-reduce:animate-none">
                  <Icone className="size-5" strokeWidth={1.75} />
                </span>
              </span>
            ))}
          </div>

          {/* Logo central */}
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-24 items-center justify-center border border-white/25 bg-white/10 backdrop-blur-sm">
              <Logo className="size-12 text-white" />
            </span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          <span className="font-heading text-3xl font-semibold tracking-widest uppercase">
            Project Scan
          </span>
          <p className="max-w-xs text-sm leading-relaxed text-white/75">
            Reconhecimento, portas e vulnerabilidades — com evidência, horário
            e o passo exato de cada varredura.
          </p>
        </div>
      </div>
    </div>
  )
}
