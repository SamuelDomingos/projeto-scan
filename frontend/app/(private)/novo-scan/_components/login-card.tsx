"use client"

import { Controller, type UseFormReturn } from "react-hook-form"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  Card,
  CardContent,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { NovoScanFormData } from "../_schemas/novo-scan.schema"

/** Contas de teste em accordion: aparecem só quando a pessoa abre. */
export function LoginCard({ form }: { form: UseFormReturn<NovoScanFormData> }) {
  return (
    <Card>
      <CardContent className="py-2">
        <Accordion type="single" collapsible>
          <AccordionItem value="contas" className="border-b-0">
            <AccordionTrigger className="py-3 text-sm font-medium hover:no-underline">
              Conta de teste (opcional)
            </AccordionTrigger>

            <AccordionContent className="flex flex-col gap-5 pb-4">
              <Controller
                name="loginUser"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="loginUser">Usuário</FieldLabel>

                    <Input
                      id="loginUser"
                      placeholder="admin"
                      autoComplete="off"
                      aria-invalid={fieldState.invalid}
                      value={field.value ?? ""}
                      onChange={(evento) => field.onChange(evento.target.value)}
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                    />

                    {fieldState.error && (
                      <p className="text-sm text-destructive">
                        {fieldState.error.message}
                      </p>
                    )}
                  </Field>
                )}
              />

              <Controller
                name="loginPass"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="loginPass">Senha</FieldLabel>

                    <Input
                      id="loginPass"
                      type="password"
                      placeholder="••••••••"
                      autoComplete="off"
                      aria-invalid={fieldState.invalid}
                      value={field.value ?? ""}
                      onChange={(evento) => field.onChange(evento.target.value)}
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                    />

                    {fieldState.error && (
                      <p className="text-sm text-destructive">
                        {fieldState.error.message}
                      </p>
                    )}
                  </Field>
                )}
              />

              <FieldDescription>
                O motor tenta login automático no alvo autorizado antes do
                crawl, só com contas de teste que você tem autorização para
                usar. Vazio = o motor tenta apenas credenciais padrão
                conhecidas.
              </FieldDescription>

              <div className="flex flex-col gap-5 border-t pt-5">
                <div className="flex flex-col gap-1.5">
                  <p className="text-sm font-medium">
                    Segunda conta de teste (opcional)
                  </p>
                  <FieldDescription>
                    Usada para comparar acesso entre contas (IDOR/autorização).
                    Só contas de teste que você tem autorização para usar;
                    exige a conta principal preenchida.
                  </FieldDescription>
                </div>

                <Controller
                  name="loginUser2"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="loginUser2">
                        Usuário (menor privilégio)
                      </FieldLabel>

                      <Input
                        id="loginUser2"
                        placeholder="usuario.comum"
                        autoComplete="off"
                        aria-invalid={fieldState.invalid}
                        value={field.value ?? ""}
                        onChange={(evento) => field.onChange(evento.target.value)}
                        onBlur={field.onBlur}
                        name={field.name}
                        ref={field.ref}
                      />

                      {fieldState.error && (
                        <p className="text-sm text-destructive">
                          {fieldState.error.message}
                        </p>
                      )}
                    </Field>
                  )}
                />

                <Controller
                  name="loginPass2"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="loginPass2">Senha</FieldLabel>

                      <Input
                        id="loginPass2"
                        type="password"
                        placeholder="••••••••"
                        autoComplete="off"
                        aria-invalid={fieldState.invalid}
                        value={field.value ?? ""}
                        onChange={(evento) => field.onChange(evento.target.value)}
                        onBlur={field.onBlur}
                        name={field.name}
                        ref={field.ref}
                      />

                      {fieldState.error && (
                        <p className="text-sm text-destructive">
                          {fieldState.error.message}
                        </p>
                      )}
                    </Field>
                  )}
                />
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  )
}
