"use client"

import * as React from "react"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react"
import { Controller } from "react-hook-form"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"

import type { AuthMode } from "../_schemas/auth.schema"
import { useAuthForm } from "../_hooks/use-form-auth-hook"

const CONTEUDO: Record<
  AuthMode,
  { eyebrow: string; titulo: string; sub: string }
> = {
  entrar: {
    eyebrow: "// acesso seguro",
    titulo: "Bem-vindo de volta",
    sub: "Entre para acompanhar seus domínios e varreduras.",
  },
  cadastrar: {
    eyebrow: "// nova conta",
    titulo: "Crie sua conta",
    sub: "Cadastre-se para começar a mapear sua superfície de ataque.",
  },
  recuperar: {
    eyebrow: "// recuperação",
    titulo: "Esqueceu a senha?",
    sub: "Informe seu e-mail. O link de redefinição aparece no console do backend (ambiente local).",
  },
  redefinir: {
    eyebrow: "// nova senha",
    titulo: "Redefinir senha",
    sub: "Escolha uma nova senha para sua conta.",
  },
}

type AuthFormProps = {
  modo: AuthMode
  token?: string
} & Omit<React.ComponentProps<"form">, "onSubmit">

export function AuthForm({
  modo,
  token,
  className,
  ...props
}: AuthFormProps) {
  const [showPassword, setShowPassword] = React.useState(false)
  const [showConfirm, setShowConfirm] = React.useState(false)

  const {
    loginForm,
    onLogin,
    loginLoading,
    registerForm,
    onRegister,
    registerLoading,
    forgotForm,
    onForgot,
    forgotLoading,
    resetForm,
    onReset,
    resetLoading,
  } = useAuthForm()
  const reduzirMovimento = useReducedMotion()

  const conteudo = CONTEUDO[modo]

  return (
    <form
      className={cn(
        "w-full max-w-md border border-border bg-card/85 p-6 shadow-[0_28px_80px_-40px_rgb(0_0_0/0.5)] backdrop-blur-xl md:p-8",
        className
      )}
      onSubmit={(evento) => {
        if (modo === "entrar") return loginForm.handleSubmit(onLogin)(evento)
        if (modo === "cadastrar")
          return registerForm.handleSubmit(onRegister)(evento)
        if (modo === "recuperar")
          return forgotForm.handleSubmit(onForgot)(evento)
        if (token)
          return resetForm.handleSubmit((d) => onReset(d, token))(evento)
        evento.preventDefault()
      }}
      {...props}
    >
      <motion.div
        className="flex flex-col gap-6"
        initial={reduzirMovimento ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        key={modo}
      >
        <header className="flex flex-col gap-2">
          <span className="font-mono text-[0.6875rem] tracking-[0.2em] text-primary uppercase">
            {conteudo.eyebrow}
          </span>

          <h1 className="font-heading text-2xl font-semibold tracking-wider uppercase">
            {conteudo.titulo}
          </h1>

          <p className="text-sm text-muted-foreground">{conteudo.sub}</p>
        </header>

        {modo === "entrar" && (
          <FieldGroup>
            <Controller
              name="email"
              control={loginForm.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>Email</FieldLabel>

                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <Mail className="text-muted-foreground" />
                    </InputGroupAddon>

                    <InputGroupInput
                      {...field}
                      id={field.name}
                      type="email"
                      placeholder="m@example.com"
                      autoComplete="email"
                      aria-invalid={fieldState.invalid}
                    />
                  </InputGroup>

                  {fieldState.error && (
                    <p className="text-sm text-destructive">
                      {fieldState.error.message}
                    </p>
                  )}
                </Field>
              )}
            />

            <Controller
              name="password"
              control={loginForm.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>Senha</FieldLabel>

                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <Lock className="text-muted-foreground" />
                    </InputGroupAddon>

                    <InputGroupInput
                      {...field}
                      id={field.name}
                      type={showPassword ? "text" : "password"}
                      placeholder="Digite sua senha"
                      aria-invalid={fieldState.invalid}
                      autoComplete="current-password"
                    />

                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Ocultar senha" : "Mostrar senha"
                        }
                      >
                        {showPassword ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>

                  {fieldState.error && (
                    <p className="text-sm text-destructive">
                      {fieldState.error.message}
                    </p>
                  )}
                </Field>
              )}
            />

            <div className="-mt-2 flex justify-end">
              <Link
                href="/auth?etapa=recuperar"
                className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Esqueceu a senha?
              </Link>
            </div>

            <Button
              size="lg"
              type="submit"
              disabled={loginLoading}
              className="w-full"
            >
              {loginLoading ? (
                "Entrando..."
              ) : (
                <>
                  <span>Acessar conta</span>
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </FieldGroup>
        )}

        {modo === "cadastrar" && (
          <FieldGroup>
            <Controller
              name="name"
              control={registerForm.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>
                    Nome{" "}
                    <span className="font-normal text-muted-foreground">
                      (opcional)
                    </span>
                  </FieldLabel>

                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <User className="text-muted-foreground" />
                    </InputGroupAddon>

                    <InputGroupInput
                      {...field}
                      id={field.name}
                      type="text"
                      placeholder="Como devemos te chamar"
                      autoComplete="name"
                      aria-invalid={fieldState.invalid}
                    />
                  </InputGroup>

                  {fieldState.error && (
                    <p className="text-sm text-destructive">
                      {fieldState.error.message}
                    </p>
                  )}
                </Field>
              )}
            />

            <Controller
              name="email"
              control={registerForm.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>Email</FieldLabel>

                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <Mail className="text-muted-foreground" />
                    </InputGroupAddon>

                    <InputGroupInput
                      {...field}
                      id={field.name}
                      type="email"
                      placeholder="m@example.com"
                      autoComplete="email"
                      aria-invalid={fieldState.invalid}
                    />
                  </InputGroup>

                  {fieldState.error && (
                    <p className="text-sm text-destructive">
                      {fieldState.error.message}
                    </p>
                  )}
                </Field>
              )}
            />

            <Controller
              name="password"
              control={registerForm.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>Senha</FieldLabel>

                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <Lock className="text-muted-foreground" />
                    </InputGroupAddon>

                    <InputGroupInput
                      {...field}
                      id={field.name}
                      type={showPassword ? "text" : "password"}
                      placeholder="Mínimo de 8 caracteres"
                      aria-invalid={fieldState.invalid}
                      autoComplete="new-password"
                    />

                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Ocultar senha" : "Mostrar senha"
                        }
                      >
                        {showPassword ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>

                  {fieldState.error && (
                    <p className="text-sm text-destructive">
                      {fieldState.error.message}
                    </p>
                  )}
                </Field>
              )}
            />

            <Controller
              name="confirmPassword"
              control={registerForm.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>Confirmar senha</FieldLabel>

                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <Lock className="text-muted-foreground" />
                    </InputGroupAddon>

                    <InputGroupInput
                      {...field}
                      id={field.name}
                      type={showConfirm ? "text" : "password"}
                      placeholder="Repita a senha"
                      aria-invalid={fieldState.invalid}
                      autoComplete="new-password"
                    />

                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        type="button"
                        onClick={() => setShowConfirm((prev) => !prev)}
                        aria-label={
                          showConfirm ? "Ocultar senha" : "Mostrar senha"
                        }
                      >
                        {showConfirm ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>

                  {fieldState.error && (
                    <p className="text-sm text-destructive">
                      {fieldState.error.message}
                    </p>
                  )}
                </Field>
              )}
            />

            <Button
              size="lg"
              type="submit"
              disabled={registerLoading}
              className="w-full"
            >
              {registerLoading ? (
                "Criando conta..."
              ) : (
                <>
                  <span>Criar conta</span>
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </FieldGroup>
        )}

        {modo === "recuperar" && (
          <FieldGroup>
            <Controller
              name="email"
              control={forgotForm.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>Email</FieldLabel>

                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <Mail className="text-muted-foreground" />
                    </InputGroupAddon>

                    <InputGroupInput
                      {...field}
                      id={field.name}
                      type="email"
                      placeholder="m@example.com"
                      autoComplete="email"
                      aria-invalid={fieldState.invalid}
                    />
                  </InputGroup>

                  {fieldState.error && (
                    <p className="text-sm text-destructive">
                      {fieldState.error.message}
                    </p>
                  )}
                </Field>
              )}
            />

            <Button
              size="lg"
              type="submit"
              disabled={forgotLoading}
              className="w-full"
            >
              {forgotLoading ? (
                "Enviando..."
              ) : (
                <>
                  <span>Enviar link de recuperação</span>
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </FieldGroup>
        )}

        {modo === "redefinir" &&
          (token ? (
            <FieldGroup>
              <Controller
                name="password"
                control={resetForm.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name}>Nova senha</FieldLabel>

                    <InputGroup>
                      <InputGroupAddon align="inline-start">
                        <Lock className="text-muted-foreground" />
                      </InputGroupAddon>

                      <InputGroupInput
                        {...field}
                        id={field.name}
                        type={showPassword ? "text" : "password"}
                        placeholder="Mínimo de 8 caracteres"
                        aria-invalid={fieldState.invalid}
                        autoComplete="new-password"
                      />

                      <InputGroupAddon align="inline-end">
                        <InputGroupButton
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword ? "Ocultar senha" : "Mostrar senha"
                          }
                        >
                          {showPassword ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>

                    {fieldState.error && (
                      <p className="text-sm text-destructive">
                        {fieldState.error.message}
                      </p>
                    )}
                  </Field>
                )}
              />

              <Controller
                name="confirmPassword"
                control={resetForm.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name}>
                      Confirmar senha
                    </FieldLabel>

                    <InputGroup>
                      <InputGroupAddon align="inline-start">
                        <Lock className="text-muted-foreground" />
                      </InputGroupAddon>

                      <InputGroupInput
                        {...field}
                        id={field.name}
                        type={showConfirm ? "text" : "password"}
                        placeholder="Repita a senha"
                        aria-invalid={fieldState.invalid}
                        autoComplete="new-password"
                      />

                      <InputGroupAddon align="inline-end">
                        <InputGroupButton
                          type="button"
                          onClick={() => setShowConfirm((prev) => !prev)}
                          aria-label={
                            showConfirm ? "Ocultar senha" : "Mostrar senha"
                          }
                        >
                          {showConfirm ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>

                    {fieldState.error && (
                      <p className="text-sm text-destructive">
                        {fieldState.error.message}
                      </p>
                    )}
                  </Field>
                )}
              />

              <Button
                size="lg"
                type="submit"
                disabled={resetLoading}
                className="w-full"
              >
                {resetLoading ? (
                  "Salvando..."
                ) : (
                  <>
                    <span>Redefinir senha</span>
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </FieldGroup>
          ) : (
            <div className="border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
              Link de recuperação inválido ou expirado.{" "}
              <Link
                href="/auth?etapa=recuperar"
                className="font-medium underline underline-offset-4"
              >
                Solicitar um novo
              </Link>
            </div>
          ))}

        <p className="text-center text-sm text-muted-foreground">
          {modo === "entrar" && (
            <>
              Não tem conta?{" "}
              <Link
                href="/auth?etapa=cadastrar"
                className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                Criar conta
              </Link>
            </>
          )}

          {modo === "cadastrar" && (
            <>
              Já tem conta?{" "}
              <Link
                href="/auth"
                className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                Entrar
              </Link>
            </>
          )}

          {(modo === "recuperar" || modo === "redefinir") && (
            <>
              Lembrou a senha?{" "}
              <Link
                href="/auth"
                className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                Voltar ao login
              </Link>
            </>
          )}
        </p>
      </motion.div>
    </form>
  )
}
