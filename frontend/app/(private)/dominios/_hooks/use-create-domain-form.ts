"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

import { useCriarDominio } from "@/hooks/use-domains"
import { domainSchema, type DomainFormData } from "../_schemas/domain.schema"

/** Formulário do dialog de cadastro: valida e cria o domínio. */
export function useCreateDomainForm(onCriado: () => void) {
  const criar = useCriarDominio()

  const form = useForm<DomainFormData>({
    resolver: zodResolver(domainSchema),
    defaultValues: { name: "", description: "", authorizationConfirmed: false },
  })

  const enviar = form.handleSubmit((data) =>
    criar.mutate(
      {
        name: data.name,
        description: data.description?.trim() || undefined,
        authorizationConfirmed: data.authorizationConfirmed,
      },
      {
        onSuccess: () => {
          form.reset()
          onCriado()
        },
      }
    )
  )

  return { form, enviar, criar }
}
