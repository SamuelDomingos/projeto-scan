import { z } from "zod"

export const perfilSchema = z.object({
  name: z
    .string()
    .trim()
    .max(80, "Máximo de 80 caracteres")
    .optional()
    .or(z.literal("")),
})

export const senhaSchema = z
  .object({
    currentPassword: z.string().min(1, "Informe a senha atual"),
    newPassword: z
      .string()
      .min(8, "A nova senha deve ter ao menos 8 caracteres")
      .max(72, "Máximo de 72 caracteres"),
    confirmPassword: z.string(),
  })
  .refine((dados) => dados.newPassword === dados.confirmPassword, {
    message: "As senhas não conferem",
    path: ["confirmPassword"],
  })

export type PerfilFormData = z.infer<typeof perfilSchema>
export type SenhaFormData = z.infer<typeof senhaSchema>
