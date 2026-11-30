"use client"

import { PageHeader } from "@/components/scan/page-header"
import { AuthorizationCard } from "./_components/authorization-card"
import { EgressSwitch } from "./_components/egress-switch"
import { IntensityPicker } from "./_components/intensity-picker"
import { LoginCard } from "./_components/login-card"
import { ScanPreview } from "./_components/scan-preview"
import { ScanTypePicker } from "./_components/scan-type-picker"
import { SurfaceCard } from "./_components/surface-card"
import { TargetCard } from "./_components/target-card"
import { useNovoScan } from "./_hooks/use-novo-scan"

export default function NovoScanPage() {
  const {
    form,
    intensity,
    scanType,
    egress,
    enviar,
    autorizados,
    sugestoes,
    dominios,
    dominioConhecido,
    memoria,
    criar,
  } = useNovoScan()

  function selecionarTipo(tipo: typeof scanType) {
    form.setValue("scanType", tipo, { shouldValidate: true })

    if (tipo === "active") {
      form.setValue("intensity", "aggressive", { shouldValidate: true })
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="// operação"
        titulo="Novo scan"
        descricao="Escolha o alvo, o tipo e a intensidade. O worker só executa com autorização confirmada e dentro do modo configurado no servidor."
      />

      <form
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
        onSubmit={enviar}
      >
        <div className="flex flex-col gap-6">
          <TargetCard
            form={form}
            autorizados={autorizados}
            sugestoes={sugestoes}
            carregando={dominios.isLoading}
          />

          <SurfaceCard
            dominio={dominioConhecido}
            detalhe={memoria.data}
            carregando={memoria.isLoading}
          />

          <LoginCard form={form} />

          <ScanTypePicker valor={scanType} onSelecionar={selecionarTipo} />

          <IntensityPicker
            valor={intensity}
            onSelecionar={(valor) =>
              form.setValue("intensity", valor, { shouldValidate: true })
            }
            erro={form.formState.errors.intensity?.message}
          />

          <EgressSwitch
            valor={egress}
            onSelecionar={(valor) =>
              form.setValue("egress", valor, { shouldValidate: true })
            }
            erro={form.formState.errors.egress?.message}
          />

          <AuthorizationCard
            marcado={form.watch("authorizationConfirmed")}
            onMarcar={(valor) =>
              form.setValue("authorizationConfirmed", valor, {
                shouldValidate: true,
              })
            }
            erro={form.formState.errors.authorizationConfirmed?.message}
            intensidade={intensity}
            tipoScan={scanType}
            exploracaoMarcada={form.watch("authorizationExploit")}
            onExploracaoMarcar={(valor) =>
              form.setValue("authorizationExploit", valor, {
                shouldValidate: true,
              })
            }
            exploracaoErro={form.formState.errors.authorizationExploit?.message}
            negocioMarcado={form.watch("authorizationBusinessLogic")}
            onNegocioMarcar={(valor) =>
              form.setValue("authorizationBusinessLogic", valor, {
                shouldValidate: true,
              })
            }
          />
        </div>

        <ScanPreview
          scanType={scanType}
          intensity={intensity}
          enviando={criar.isPending}
          desabilitado={false}
        />
      </form>
    </>
  )
}
