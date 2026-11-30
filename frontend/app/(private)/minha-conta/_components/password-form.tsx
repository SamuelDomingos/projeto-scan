"use client"

import type { UseFormReturn } from "react-hook-form"
import { KeyRound } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { SenhaFormData } from "../_schemas/account.schema"

export function PasswordForm({
  form,
  enviando,
  enviar,
}: {
  form: UseFormReturn<SenhaFormData>
  enviando: boolean
  enviar: () => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <KeyRound className="size-4 text-primary" aria-hidden />
          Senha
        </CardTitle>
        <CardDescription>
          Ao trocar a senha, todas as outras sessões são encerradas.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form className="flex max-w-md flex-col gap-4" onSubmit={enviar}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="currentPassword">Senha atual</FieldLabel>
              <Input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                {...form.register("currentPassword")}
              />
              {form.formState.errors.currentPassword && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.currentPassword.message}
                </p>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="newPassword">Nova senha</FieldLabel>
              <Input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                {...form.register("newPassword")}
              />
              {form.formState.errors.newPassword && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.newPassword.message}
                </p>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="confirmPassword">
                Confirmar nova senha
              </FieldLabel>
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                {...form.register("confirmPassword")}
              />
              {form.formState.errors.confirmPassword && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.confirmPassword.message}
                </p>
              )}
            </Field>
          </FieldGroup>

          <Button type="submit" size="sm" className="w-fit" disabled={enviando}>
            {enviando ? "Trocando..." : "Trocar senha"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
