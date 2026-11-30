"use client"

import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useCreateDomainForm } from "../_hooks/use-create-domain-form"

/** Dialog de cadastro de alvo com confirmação de autorização escrita. */
export function CreateDomainDialog({
  aberto,
  onAbertoChange,
}: {
  aberto: boolean
  onAbertoChange: (aberto: boolean) => void
}) {
  const { form, enviar, criar } = useCreateDomainForm(() =>
    onAbertoChange(false)
  )

  return (
    <Dialog open={aberto} onOpenChange={onAbertoChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus />
          Cadastrar domínio
        </Button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo domínio</DialogTitle>
          <DialogDescription>
            Cadastre o alvo. A autorização escrita é registrada com data e hora.
          </DialogDescription>
        </DialogHeader>

        <form className="flex flex-col gap-5" onSubmit={enviar}>
          <FieldGroup>
            <Field data-invalid={Boolean(form.formState.errors.name)}>
              <FieldLabel htmlFor="name">Domínio</FieldLabel>
              <Input id="name" placeholder="exemplo.com" {...form.register("name")} />
              {form.formState.errors.name && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.name.message}
                </p>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="description">Descrição (opcional)</FieldLabel>
              <Textarea
                id="description"
                rows={3}
                placeholder="Time responsável, ambiente, referência da autorização..."
                {...form.register("description")}
              />
              <FieldDescription>
                Guarde aqui a referência do documento de autorização.
              </FieldDescription>
            </Field>

            <div className="flex items-start gap-2.5 border border-border p-3">
              <Checkbox
                id="authorizationConfirmed"
                checked={form.watch("authorizationConfirmed")}
                onCheckedChange={(valor) =>
                  form.setValue("authorizationConfirmed", valor === true)
                }
                className="mt-0.5"
              />
              <label
                htmlFor="authorizationConfirmed"
                className="flex flex-col gap-1 text-sm"
              >
                <span>
                  Possuo autorização escrita do responsável por este domínio.
                </span>
                <span className="text-xs text-muted-foreground">
                  Sem esta confirmação o domínio fica bloqueado para scans.
                </span>
              </label>
            </div>
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onAbertoChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={criar.isPending}>
              {criar.isPending ? "Salvando..." : "Cadastrar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
