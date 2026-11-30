"use client"

import { PageHeader } from "@/components/scan/page-header"
import { PasswordForm } from "./_components/password-form"
import { ProfileForm } from "./_components/profile-form"
import { ProfileSummary } from "./_components/profile-summary"
import { useAccountForms } from "./_hooks/use-account-forms"

export default function MinhaContaPage() {
  const {
    perfilForm,
    senhaForm,
    salvarPerfil,
    trocarSenha,
    enviarPerfil,
    enviarSenha,
  } = useAccountForms()

  return (
    <>
      <PageHeader
        eyebrow="// conta"
        titulo="Minha conta"
        descricao="Perfil, senha e sessão ativa."
      />

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <ProfileSummary />

        <div className="flex flex-col gap-6">
          <ProfileForm
            form={perfilForm}
            enviando={salvarPerfil.isPending}
            enviar={enviarPerfil}
          />
          <PasswordForm
            form={senhaForm}
            enviando={trocarSenha.isPending}
            enviar={enviarSenha}
          />
        </div>
      </div>
    </>
  )
}
