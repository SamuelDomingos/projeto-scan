import { checarCancelamento } from "../cancel"
import { config } from "../config"
import {
  registrarCoverage,
  registrarEvidence,
  registrarFinding,
  registrarObservacao,
} from "../graph"
import { urlEmEscopo } from "../guard"
import { requisitar } from "../http"
import { montarReproducao } from "../repro"
import type { Contexto } from "../pipeline"
import { TIME_AUXILIAR, limitar } from "./comum"

const MAX_PAGINAS_GITHUB = 5
const MAX_REPOS_GITHUB = 5

const ORGS_GITHUB_IGNORADAS = new Set([
  "features",
  "topics",
  "about",
  "pricing",
  "login",
  "join",
  "apps",
  "marketplace",
  "sponsors",
  "security",
  "site",
  "contact",
])

const REPOS_GITHUB_IGNORADOS = new Set([
  "issues",
  "pulls",
  "search",
  "notifications",
  "settings",
  "explore",
])

type ItemCodeSearch = {
  repository?: { full_name?: string }
  path?: string
  html_url?: string
}

function cabecalhosGithub(): Record<string, string> {
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "user-agent": "project-scan",
  }
  if (config.githubToken) headers.authorization = `Bearer ${config.githubToken}`
  return headers
}

function pathSensivel(path: string): boolean {
  return (
    /\.env/i.test(path) ||
    /(^|\/)(\.aws|\.ssh|id_rsa|credentials)(\/|$)/i.test(path) ||
    /(secret|credential|password|token|api[_-]?key)/i.test(path)
  )
}

export async function verificarGithub(ctx: Contexto): Promise<void> {
  const { scanId } = ctx
  const paginas = limitar(
    [...ctx.urls].filter((url) => urlEmEscopo(url, ctx) && /^https?:\/\//i.test(url)),
    MAX_PAGINAS_GITHUB
  )

  const repos = new Set<string>()

  for (const pagina of paginas) {
    await checarCancelamento(scanId)
    const resposta = await requisitar(pagina, {
      timeoutMs: TIME_AUXILIAR,
      maxBytes: 300_000,
      seguirRedirect: true,
      validarUrl: (destino) => urlEmEscopo(destino, ctx),
    })
    if (!resposta || resposta.status !== 200) continue

    const regex = /https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/g
    let casamento: RegExpExecArray | null

    while ((casamento = regex.exec(resposta.body)) !== null) {
      const org = (casamento[1] ?? "").toLowerCase()
      const repo = (casamento[2] ?? "").replace(/\.git$/i, "").replace(/[),.;]+$/, "")
      if (!org || !repo) continue
      if (ORGS_GITHUB_IGNORADAS.has(org) || REPOS_GITHUB_IGNORADOS.has(repo.toLowerCase())) {
        continue
      }
      repos.add(`${org}/${repo}`)
    }
  }

  const headers = cabecalhosGithub()

  if (repos.size === 0) {
    await registrarCoverage(
      scanId,
      "github",
      "skipped",
      "Nenhum link github.com nas páginas crawleadas."
    )
  } else {
    let publicos = 0

    for (const repo of limitar([...repos], MAX_REPOS_GITHUB)) {
      await checarCancelamento(scanId)
      const url = `https://api.github.com/repos/${repo}`
      const resposta = await requisitar(url, { timeoutMs: TIME_AUXILIAR, headers })

      if (!resposta) continue

      if (resposta.status === 200) {
        publicos += 1
        await registrarObservacao(scanId, null, "osint", `Repositório GitHub público: ${repo}`, {
          repo,
          url,
        })
        continue
      }

      if (resposta.status === 403 || resposta.status === 429) {
        await registrarCoverage(scanId, "github", "skipped", "GitHub API limite/rate limit.")
        return
      }
    }

    await registrarCoverage(
      scanId,
      "github",
      "tested",
      `${repos.size} repositório(s) citados; ${publicos} público(s).`
    )
  }

  if (!config.githubToken) {
    await registrarCoverage(
      scanId,
      "github-code-search",
      "skipped",
      "GITHUB_TOKEN ausente: code search exige autenticação."
    )
    return
  }

  const consulta = encodeURIComponent(`"${ctx.alvo}"`)
  const busca = await requisitar(
    `https://api.github.com/search/code?q=${consulta}&per_page=5`,
    { timeoutMs: TIME_AUXILIAR, headers }
  )

  if (!busca || busca.status !== 200) {
    await registrarCoverage(
      scanId,
      "github-code-search",
      "skipped",
      `GitHub code search indisponível${busca ? ` (status ${busca.status})` : ""}.`
    )
    return
  }

  let itens: ItemCodeSearch[] = []

  try {
    const dado = JSON.parse(busca.body) as { items?: ItemCodeSearch[] }
    if (Array.isArray(dado.items)) itens = dado.items
  } catch {
    await registrarCoverage(scanId, "github-code-search", "skipped", "Resposta inválida da API.")
    return
  }

  for (const item of limitar(itens, 5)) {
    const repo = item.repository?.full_name ?? "repositório desconhecido"
    const path = item.path ?? "caminho desconhecido"
    const htmlUrl = item.html_url ?? ""

    if (pathSensivel(path)) {
      const findingId = await registrarFinding(scanId, {
        title: `Credencial exposta em repositório público: ${repo}`,
        severity: "HIGH",
        tool: "osint",
        cwe: "CWE-798",
        url: htmlUrl || null,
        asset: repo,
        description: `O repositório público "${repo}" cita o domínio ${ctx.alvo} em um caminho com aparência de credencial (${path}). Nenhum segredo foi baixado ou armazenado.`,
        evidence: `Repositório: ${repo}\nCaminho: ${path}\nURL: ${htmlUrl}`,
        reproduction: montarReproducao([
          `Abra a referência pública: ${htmlUrl || `https://github.com/${repo}`}`,
          `Confira o caminho "${path}" e confirme se há credencial válida sem copiar o segredo para o relatório.`,
          "Solicite remoção do conteúdo e rotação imediata da credencial.",
        ]),
        remediation:
          "Remova o segredo do repositório, purge o histórico, rotacione a credencial e adote varredura de secrets no CI.",
        raw: { repo, path, htmlUrl },
      })
      await registrarEvidence(
        scanId,
        "HTTP",
        `GitHub code search: ${repo}/${path}\n${htmlUrl}`,
        findingId
      )
      continue
    }

    await registrarObservacao(
      scanId,
      null,
      "osint",
      `Repositório cita ${ctx.alvo}: ${repo}/${path}`,
      { repo, path, htmlUrl }
    )
  }

  await registrarCoverage(
    scanId,
    "github-code-search",
    "tested",
    `${itens.length} referência(s) ao domínio no GitHub.`
  )
}
