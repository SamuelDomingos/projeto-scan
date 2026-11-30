"use client"

import Link from "next/link"
import { Controller, type UseFormReturn } from "react-hook-form"
import { Globe } from "lucide-react"

import type { Domain } from "@/lib/api"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import type { NovoScanFormData } from "../_schemas/novo-scan.schema"

const LISTA_DOMINIOS = "dominios-sugeridos"

/** Seção de alvo: hostname digitável, sugestões e atalhos autorizados. */
export function TargetCard({
  form,
  autorizados,
  sugestoes,
  carregando,
}: {
  form: UseFormReturn<NovoScanFormData>
  autorizados: Domain[]
  sugestoes: Domain[]
  carregando: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Alvo</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {carregando && (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        )}

        <Controller
          name="domain"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="domain">Domínio do alvo</FieldLabel>

              <Input
                id="domain"
                placeholder="exemplo.com"
                autoComplete="off"
                spellCheck={false}
                list={LISTA_DOMINIOS}
                aria-invalid={fieldState.invalid}
                value={field.value}
                onChange={(evento) => field.onChange(evento.target.value)}
                onBlur={field.onBlur}
                name={field.name}
                ref={field.ref}
              />

              <datalist id={LISTA_DOMINIOS}>
                {sugestoes.map((dominio) => (
                  <option key={dominio.id} value={dominio.name} />
                ))}
              </datalist>

              <FieldDescription>
                Digite o hostname (sem http:// nem caminho). Domínios já
                cadastrados aparecem como sugestão.
              </FieldDescription>

              {fieldState.error && (
                <p className="text-sm text-destructive">
                  {fieldState.error.message}
                </p>
              )}
            </Field>
          )}
        />

        {!carregando && autorizados.length === 0 && (
          <div className="flex flex-col items-start gap-3 border border-dashed border-border p-4">
            <Globe className="size-5 text-muted-foreground" aria-hidden />
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium">
                Nenhum domínio autorizado
              </span>
              <span className="text-sm text-muted-foreground">
                Cadastre um domínio e confirme a autorização escrita antes de
                iniciar um scan.
              </span>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/dominios">Ir para Domínios</Link>
            </Button>
          </div>
        )}

        {autorizados.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[0.5625rem] tracking-[0.15em] text-muted-foreground uppercase">
              domínios autorizados
            </span>

            <div className="flex flex-wrap gap-1.5">
              {autorizados.map((dominio) => (
                <button
                  key={dominio.id}
                  type="button"
                  onClick={() =>
                    form.setValue("domain", dominio.name, {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }
                  className="border border-border bg-muted/40 px-2 py-1 font-mono text-[0.625rem] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  {dominio.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <Field>
          <FieldLabel htmlFor="label">Nome do scan (opcional)</FieldLabel>
          <Input
            id="label"
            placeholder="Ex.: auditoria de novembro"
            {...form.register("label")}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="target">Alvo específico (opcional)</FieldLabel>
          <Input id="target" placeholder="api.exemplo.com" {...form.register("target")} />
          <FieldDescription>
            Vazio = hostname informado acima. Use para subdomínios ou hosts
            isolados dentro do escopo autorizado.
          </FieldDescription>
        </Field>
      </CardContent>
    </Card>
  )
}
