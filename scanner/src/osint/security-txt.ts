import { checarCancelamento } from "../cancel"
import { registrarCoverage, registrarObservacao, upsertAsset } from "../graph"
import { urlEmEscopo } from "../guard"
import { requisitar } from "../http"
import type { Contexto } from "../pipeline"
import { TIME_AUXILIAR } from "./comum"

export async function checarSecurityTxt(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  const caminhos = ["/.well-known/security.txt", "/security.txt"]

  for (const caminho of caminhos) {
    const url = `https://${ctx.alvo}${caminho}`
    if (!urlEmEscopo(url, ctx)) continue

    await checarCancelamento(scanId)
    const resposta = await requisitar(url, {
      timeoutMs: TIME_AUXILIAR,
      maxBytes: 20_000,
      seguirRedirect: true,
      validarUrl: (destino) => urlEmEscopo(destino, ctx),
    })
    if (!resposta || resposta.status !== 200 || !resposta.body.trim()) continue

    const assetId = await upsertAsset(scanId, "URL", url, null, {
      fonte: "security.txt",
    })
    await registrarObservacao(scanId, assetId, "osint", `security.txt encontrado em ${url}`, {
      url,
      status: resposta.status,
      amostra: resposta.body.trim().slice(0, 500),
    })
    await registrarCoverage(scanId, "security.txt", "tested", `Encontrado em ${caminho}.`)
    return
  }

  await registrarCoverage(scanId, "security.txt", "clean", "security.txt não encontrado.")
}
