"use client"

import type { UseFormReturn } from "react-hook-form"
import { UserRound } from "lucide-react"

import { useAuth } from "@/context/auth-context"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { PerfilFormData } from "../_schemas/account.schema"

export function ProfileForm({
  form,
  enviando,
  enviar,
}: {
  form: UseFormReturn<PerfilFormData>
  enviando: boolean
  enviar: () => void
}) {
  const { user } = useAuth()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <UserRound className="size-4 text-primary" aria-hidden />
          Perfil
        </CardTitle>
        <CardDescription>
          O e-mail é o identificador da conta e não pode ser alterado aqui.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form className="flex max-w-md flex-col gap-4" onSubmit={enviar}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="name">Nome</FieldLabel>
              <Input
                id="name"
                placeholder="Como devemos te chamar"
                {...form.register("name")}
              />
              {form.formState.errors.name && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.name.message}
                </p>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="email">E-mail</FieldLabel>
              <Input
                id="email"
                type="email"
                value={user?.email ?? ""}
                disabled
                readOnly
              />
              <FieldDescription>
                Fale com o administrador se precisar trocar o e-mail.
              </FieldDescription>
            </Field>
          </FieldGroup>

          <Button type="submit" size="sm" className="w-fit" disabled={enviando}>
            {enviando ? "Salvando..." : "Salvar perfil"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
