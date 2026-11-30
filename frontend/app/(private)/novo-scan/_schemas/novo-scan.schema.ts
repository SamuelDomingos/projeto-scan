import { z } from "zod"

import type { ScanIntensity, ScanType } from "@/lib/api"

export const INTENSIDADES: ScanIntensity[] = [
  "light",
  "standard",
  "aggressive",
]

export const TIPOS_SCAN: ScanType[] = ["both", "active"]

/** Hostname sem esquema, caminho ou espaço. Aceita um ou mais rótulos. */
const HOSTNAME =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i

export const novoScanSchema = z
  .object({
    domain: z
      .string()
      .trim()
      .min(1, "Informe o domínio do alvo")
      .max(253, "Máximo de 253 caracteres")
      .regex(
        HOSTNAME,
        "Hostname inválido: use apenas o nome, sem http:// ou caminho"
      ),
    label: z.string().max(120, "Máximo de 120 caracteres").optional(),
    target: z.string().max(253, "Máximo de 253 caracteres").optional(),
    intensity: z.enum(["light", "standard", "aggressive"]),
    scanType: z.enum(["both", "active"]),
    egress: z.string().min(1, "Escolha a rota de saída"),
    authorizationConfirmed: z.boolean().refine((valor) => valor === true, {
      message: "A autorização escrita é obrigatória para iniciar o scan.",
    }),
    authorizationExploit: z.boolean(),
    authorizationBusinessLogic: z.boolean(),
    loginUser: z.string().max(80, "Máximo de 80 caracteres").optional(),
    loginPass: z.string().max(120, "Máximo de 120 caracteres").optional(),
    loginUser2: z.string().max(80, "Máximo de 80 caracteres").optional(),
    loginPass2: z.string().max(120, "Máximo de 120 caracteres").optional(),
  })
  .refine(
    (dados) =>
      dados.scanType !== "active" || dados.intensity === "aggressive",
    {
      message: "Somente exploração exige intensidade agressiva",
      path: ["intensity"],
    }
  )
  .refine(
    (dados) =>
      dados.scanType !== "active" && dados.intensity !== "aggressive"
        ? true
        : dados.authorizationExploit === true,
    {
      message: "Testes ativos exigem confirmação explícita",
      path: ["authorizationExploit"],
    }
  )
  .refine(
    (dados) => {
      const usuario = dados.loginUser?.trim()
      const senha = dados.loginPass?.trim()
      return (!usuario && !senha) || Boolean(usuario && senha)
    },
    {
      message: "Informe usuário e senha de teste juntos",
      path: ["loginPass"],
    }
  )
  .refine(
    (dados) => {
      const usuario = dados.loginUser2?.trim()
      const senha = dados.loginPass2?.trim()
      return (!usuario && !senha) || Boolean(usuario && senha)
    },
    {
      message: "Informe usuário e senha da segunda conta juntos",
      path: ["loginPass2"],
    }
  )
  .refine(
    (dados) =>
      !dados.loginUser2?.trim() || Boolean(dados.loginUser?.trim()),
    {
      message: "A segunda conta exige a conta principal preenchida",
      path: ["loginUser"],
    }
  )

export type NovoScanFormData = z.infer<typeof novoScanSchema>
