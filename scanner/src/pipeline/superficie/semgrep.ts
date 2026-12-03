import { registrarCoverage } from "../../graph"
import { montarReproducao } from "../../repro"
import { executarFerramenta, ferramentaDisponivel } from "../../runner"
import type { Contexto } from "../contexto"
import { achadoInfra } from "../infra/comum"
import { baixarBundles, urlDoArquivo } from "./bundles"

const MAX_ACHADOS = 10

/** SAST leve nos bundles: só regras de severidade ERROR viram achado. */
export async function etapaSemgrep(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!(await ferramentaDisponivel("semgrep"))) {
    await registrarCoverage(scanId, "semgrep", "skipped", "Binário semgrep ausente.")
    return
  }
  const bundles = await baixarBundles(ctx)
  if (!bundles) {
    await registrarCoverage(scanId, "semgrep", "skipped", "Nenhum bundle JS em escopo (ou egress indireto).")
    return
  }

  const r = await executarFerramenta({
    scanId,
    tool: "semgrep",
    args: [
      "scan", "--config", "p/javascript", "--json", "--quiet", "--metrics", "off",
      "--timeout", "20", "--max-target-bytes", "3000000", bundles.dir,
    ],
    timeoutMs: 240_000,
  })

  type Regra = { check_id?: string; path?: string; start?: { line?: number }; extra?: { message?: string; severity?: string; metadata?: { cwe?: string[] | string } } }
  let regras: Regra[] = []
  try {
    regras = (JSON.parse(r.stdout) as { results?: Regra[] }).results ?? []
  } catch {
    // Sem JSON: semgrep falhou (rede para baixar regras, por exemplo).
  }

  const relevantes = regras.filter((x) => (x.extra?.severity ?? "").toUpperCase() === "ERROR")
  const vistos = new Set<string>()
  let total = 0
  for (const regra of relevantes) {
    if (total >= MAX_ACHADOS) break
    const url = urlDoArquivo(bundles, regra.path ?? "")
    const id = regra.check_id ?? "regra"
    const chave = `${id}|${url}`
    if (vistos.has(chave)) continue
    vistos.add(chave)
    total += 1

    const cwe = Array.isArray(regra.extra?.metadata?.cwe)
      ? regra.extra?.metadata?.cwe?.[0]
      : regra.extra?.metadata?.cwe
    await achadoInfra(
      ctx,
      {
        title: `Padrão inseguro no JavaScript (${id.split(".").pop()}) em ${url}`,
        severity: "MEDIUM",
        tool: "semgrep",
        cwe: typeof cwe === "string" ? cwe.split(":")[0] ?? null : null,
        url,
        asset: ctx.alvo,
        description: `${regra.extra?.message ?? id}${regra.start?.line ? ` (linha ${regra.start.line} do bundle)` : ""}. Candidato de análise estática: exige revisão para confirmar alcance do dado.`,
        reproduction: montarReproducao([
          `Baixe o script:\n   curl -s "${url}" -o /tmp/app.js`,
          `Rode: semgrep scan --config p/javascript /tmp/app.js`,
          `Revise a regra ${id}.`,
        ]),
        remediation: "Revise o trecho apontado e aplique a correção sugerida pela regra (sanitização, API segura).",
        raw: { regra: id, linha: regra.start?.line ?? null },
      },
      JSON.stringify(regra).slice(0, 6_000)
    )
  }

  await registrarCoverage(
    scanId,
    "semgrep",
    total > 0 ? "tested" : "clean",
    `${bundles.origem.size} bundle(s); ${total} regra(s) ERROR.`
  )
}
