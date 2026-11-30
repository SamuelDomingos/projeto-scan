import { emitirEvento } from "../../events"
import { registrarCoverage } from "../../graph"
import { ferramentaDisponivel } from "../../runner"
import { MAX_URLS_NUCLEI, type Contexto } from "../contexto"
import { limitar } from "../util"

// Nuclei com poucas URLs: prioriza páginas de aplicação, nunca CSS/JS/imagem.
const PRIORIDADE_NUCLEI =
  /setup|config|admin|panel|login|api|php|backup|\.git|\.env|swagger|actuator|upload|db|console/i

/**
 * Confere o binário e devolve as URLs priorizadas. `null` = nada a testar:
 * a cobertura do motivo já foi registrada.
 */
export async function prepararAlvos(ctx: Contexto): Promise<string[] | null> {
  const { scanId } = ctx

  if (!(await ferramentaDisponivel("nuclei"))) {
    await registrarCoverage(scanId, "nuclei", "skipped", "Binário nuclei ausente.")
    await emitirEvento(scanId, {
      type: "step.warn",
      step: "nuclei",
      message: "nuclei não está instalado; varredura de CVE/misconfig não executada.",
      severity: "warn",
    })
    return null
  }

  let urls = limitar([...ctx.urls], MAX_URLS_NUCLEI)
  if (urls.length === 0) {
    urls = limitar(
      [...ctx.vivos].map((host) => `https://${host}`),
      MAX_URLS_NUCLEI
    )
  }
  if (urls.length === 0) {
    await registrarCoverage(scanId, "nuclei", "skipped", "Nenhuma URL para testar.")
    return null
  }

  urls = [...new Set(urls)]
    .filter((url) => {
      try {
        return !/\.(css|js|mjs|map|png|jpe?g|gif|svg|ico|bmp|webp|woff2?|ttf|eot|txt|xml|json|pdf|zip|gz|tar|mp4|webm)$/i.test(
          new URL(url).pathname
        )
      } catch {
        return false
      }
    })
    .sort(
      (a, b) =>
        Number(PRIORIDADE_NUCLEI.test(b)) - Number(PRIORIDADE_NUCLEI.test(a)) ||
        a.localeCompare(b)
    )
    .slice(0, MAX_URLS_NUCLEI)

  if (urls.length === 0) {
    await registrarCoverage(scanId, "nuclei", "skipped", "Nenhuma página de aplicação para testar.")
    return null
  }

  return urls
}
