"use client"

import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

import { useDominios, useDominio } from "@/hooks/use-domains"
import { useCriarScan } from "@/hooks/use-scans"
import {
  novoScanSchema,
  type NovoScanFormData,
} from "../_schemas/novo-scan.schema"

/** Orquestra o formulário de criação: alvo, tipo, intensidade e enfileiramento. */
export function useNovoScan() {
  const router = useRouter()
  const dominios = useDominios()
  const criar = useCriarScan()

  const form = useForm<NovoScanFormData>({
    resolver: zodResolver(novoScanSchema),
    defaultValues: {
      domain: "",
      label: "",
      target: "",
      intensity: "standard",
      scanType: "both",
      egress: "direct",
      authorizationConfirmed: false,
      authorizationExploit: false,
      authorizationBusinessLogic: false,
      loginUser: "",
      loginPass: "",
      loginUser2: "",
      loginPass2: "",
    },
  })

  const intensity = form.watch("intensity")
  const scanType = form.watch("scanType")
  const egress = form.watch("egress")

  // Superfície já conhecida: se o domínio digitado existe na conta, a tela
  // mostra a memória dele (scans, achados, URLs) antes de iniciar outro.
  const listaDominios = dominios.data ?? []
  const dominioTexto = (form.watch("domain") ?? "").trim().toLowerCase()
  const dominioConhecido = listaDominios.find((item) => item.name === dominioTexto)
  const memoria = useDominio(dominioConhecido?.id)

  const enviar = form.handleSubmit((data) =>
    criar.mutate(
      {
        domain: data.domain.trim().toLowerCase(),
        intensity: data.intensity,
        scanType: data.scanType,
        egress: data.egress,
        label: data.label?.trim() || undefined,
        target: data.target?.trim() || undefined,
        loginUser: data.loginUser?.trim() || undefined,
        loginPass: data.loginPass?.trim() || undefined,
        loginUser2: data.loginUser2?.trim() || undefined,
        loginPass2: data.loginPass2?.trim() || undefined,
        authorizationConfirmed: data.authorizationConfirmed,
        authorizationExploit:
          data.scanType === "active" || data.intensity === "aggressive"
            ? data.authorizationExploit
            : false,
        authorizationBusinessLogic:
          data.authorizationExploit === true
            ? data.authorizationBusinessLogic
            : false,
      },
      {
        onSuccess: (scan) => router.push(`/meus-scans/${scan.id}`),
      }
    )
  )

  const lista = listaDominios
  const autorizados = lista.filter((dominio) => dominio.authorizationConfirmed)

  return {
    form,
    intensity,
    scanType,
    egress,
    enviar,
    dominios,
    autorizados,
    sugestoes: lista,
    dominioConhecido,
    memoria,
    criar,
  }
}
