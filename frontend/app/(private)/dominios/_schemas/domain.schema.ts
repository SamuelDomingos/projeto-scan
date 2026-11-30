import { z } from "zod"

export const domainSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Informe o domínio")
    .max(253, "Domínio muito longo")
    .regex(
      /^(?!-)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i,
      "Hostname inválido (ex.: exemplo.com)"
    ),
  description: z.string().max(500, "Máximo de 500 caracteres").optional(),
  authorizationConfirmed: z.boolean(),
})

export type DomainFormData = z.infer<typeof domainSchema>
