import z from "zod"

export const loginSchema = z.object({
  email: z.email("E-mail inválido"),
  password: z.string().min(6, "A senha deve ter ao menos 6 caracteres"),
})

export type LoginFormData = z.infer<typeof loginSchema>

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nome deve ter ao menos 2 caracteres")
      .max(80, "Nome muito longo")
      .or(z.literal("")),
    email: z.email("E-mail inválido"),
    password: z
      .string()
      .min(8, "A senha deve ter ao menos 8 caracteres")
      .max(72, "A senha deve ter no máximo 72 caracteres"),
    confirmPassword: z.string(),
  })
  .refine((dados) => dados.password === dados.confirmPassword, {
    message: "As senhas não conferem",
    path: ["confirmPassword"],
  })

export type RegisterFormData = z.infer<typeof registerSchema>

export const forgotSchema = z.object({
  email: z.email("E-mail inválido"),
})

export type ForgotFormData = z.infer<typeof forgotSchema>

export const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, "A senha deve ter ao menos 8 caracteres")
      .max(72, "A senha deve ter no máximo 72 caracteres"),
    confirmPassword: z.string(),
  })
  .refine((dados) => dados.password === dados.confirmPassword, {
    message: "As senhas não conferem",
    path: ["confirmPassword"],
  })

export type ResetFormData = z.infer<typeof resetSchema>

/** Etapas do card de autenticação (controladas pela URL /auth?etapa=...). */
export type AuthMode = "entrar" | "cadastrar" | "recuperar" | "redefinir"
