import { checarCancelamento } from "../cancel"
import {
  registrarCoverage,
  registrarEvidence,
  registrarFinding,
  registrarObservacao,
  upsertAsset,
} from "../graph"
import { requisitar } from "../http"
import { montarReproducao } from "../repro"
import type { Contexto } from "../pipeline"

const MAX_BUCKETS = 4

function nomesDeBucket(alvo: string): string[] {
  const rotulos = alvo.split(".").filter(Boolean)
  const base = rotulos.length > 1 ? rotulos.slice(0, -1).join(".") : alvo
  const comHifen = base.replace(/\./g, "-")
  const nomes = new Set<string>()

  for (const candidato of [base, comHifen, `www-${comHifen}`]) {
    const limpo = candidato
      .toLowerCase()
      .replace(/[^a-z0-9.-]/g, "-")
      .replace(/^-+|-+$/g, "")

    if (limpo.length >= 3 && limpo.length <= 63) nomes.add(limpo)
    if (nomes.size >= MAX_BUCKETS) break
  }

  return [...nomes]
}

export async function verificarBucketsS3(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  const nomes = nomesDeBucket(ctx.alvo)

  if (nomes.length === 0) {
    await registrarCoverage(scanId, "s3", "skipped", "Sem nome derivável para bucket")
    return
  }

  let publicos = 0
  let privados = 0

  for (const nome of nomes) {
    await checarCancelamento(scanId)
    const url = `https://${nome}.s3.amazonaws.com/`
    const resposta = await requisitar(url, {
      timeoutMs: 8_000,
      maxBytes: 20_000,
    })

    if (!resposta) continue

    if (resposta.status === 200 && resposta.body.includes("ListBucketResult")) {
      publicos += 1
      const assetId = await upsertAsset(scanId, "URL", url, null, { fonte: "s3" })
      const findingId = await registrarFinding(scanId, {
        title: `Bucket S3 público com listagem: ${nome}`,
        severity: "HIGH",
        tool: "osint",
        cwe: "CWE-284",
        url,
        asset: `${nome}.s3.amazonaws.com`,
        description: `O bucket S3 "${nome}" permite listagem pública de objetos, expondo arquivos do alvo.`,
        evidence: resposta.body.slice(0, 2_000),
        reproduction: montarReproducao([
          `Liste o bucket público:\n   curl -s "${url}"`,
          'Procure por "<ListBucketResult>" e pelos nomes de objetos na resposta.',
          "Não baixe nem altere objetos: registre a exposição e solicite a correção.",
        ]),
        remediation:
          "Bloqueie listagem pública (Block Public Access), revise ACL/bucket policy e remova objetos sensíveis do bucket.",
        raw: { bucket: nome, status: resposta.status },
      })
      await registrarEvidence(
        scanId,
        "HTTP",
        `GET ${url} -> ${resposta.status}\n\n${resposta.body.slice(0, 1_000)}`,
        findingId
      )
      await registrarObservacao(scanId, assetId, "osint", `Bucket S3 público: ${nome}`, {
        url,
        status: resposta.status,
      })
      continue
    }

    if (resposta.status === 403) {
      privados += 1
      await registrarObservacao(scanId, null, "osint", `Bucket S3 existe (privado): ${nome}`, {
        url,
        status: resposta.status,
      })
    }
  }

  await registrarCoverage(
    scanId,
    "s3",
    "tested",
    `${nomes.length} bucket(s) verificados; ${publicos} público(s), ${privados} privado(s).`
  )
}
