/**
 * Fundo animado da tela de login (lado do formulário): grade sutil, auroras
 * da marca e ondas sonar — 100% CSS, sem imagens externas.
 * Referência: componentes de auth do 21st.dev (gradientes + partículas/ondas).
 */
export function AuthBackdrop() {
  const ondas = [0, 1.6, 3.2, 4.8]

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Grade técnica */}
      <div
        className="absolute inset-0 opacity-50 dark:opacity-[0.14]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to right, var(--border) 0 1px, transparent 1px 56px), repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px 56px)",
        }}
      />

      {/* Auroras da marca */}
      <div className="absolute -top-32 -left-24 size-[26rem] animate-[auth-aurora_18s_ease-in-out_infinite] rounded-full bg-primary/25 blur-[110px] motion-reduce:animate-none" />
      <div className="absolute -right-28 -bottom-40 size-[24rem] animate-[auth-aurora_24s_ease-in-out_infinite_reverse] rounded-full bg-accent/20 blur-[120px] motion-reduce:animate-none" />

      {/* Ondas sonar atrás do cartão */}
      <div className="absolute top-1/2 left-1/2 hidden md:block">
        {ondas.map((atraso) => (
          <span
            key={atraso}
            className="absolute -mt-[23rem] -ml-[23rem] size-[46rem] animate-[auth-ripple_6.4s_ease-out_infinite] rounded-full border border-border/70 motion-reduce:animate-none"
            style={{ animationDelay: `${atraso}s` }}
          />
        ))}
      </div>

      {/* Vinheta inferior */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background/70" />
    </div>
  )
}
