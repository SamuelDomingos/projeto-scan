import { executarFerramenta, ferramentaDisponivel, type ResultadoExecucao } from "../runner"
import type { Contexto } from "../pipeline"
import { type AcaoFerramenta, type EstadoAgente, OBSERVACAO_MAX } from "./tipos"
import {
  FERRAMENTAS_EXECUTADAS,
  assinaturaFerramenta,
  temFlagsProibidas,
  validarFerramenta,
} from "./validacao"

const TIMEOUT_FERRAMENTA = 120_000

export async function executarAcaoFerramenta(
  ctx: Contexto,
  acao: AcaoFerramenta,
  estado: EstadoAgente
): Promise<string> {
  const validacao = validarFerramenta(ctx, acao, estado)
  if ("erro" in validacao) return `ERRO: ${validacao.erro}`

  if (!(await ferramentaDisponivel(validacao.ferramenta))) {
    return `ERRO: binário ${validacao.ferramenta} ausente na imagem.`
  }

  if (temFlagsProibidas(validacao.args)) {
    return "ERRO: flags proibidas detectadas."
  }

  const assinatura = assinaturaFerramenta(validacao.ferramenta, validacao.args)
  if (FERRAMENTAS_EXECUTADAS.has(assinatura)) {
    return "ERRO: ferramenta já executada com estes argumentos nesta rodada."
  }
  FERRAMENTAS_EXECUTADAS.add(assinatura)

  estado.ferramentas += 1

  const resultado: ResultadoExecucao = await executarFerramenta({
    scanId: ctx.scanId,
    tool: validacao.ferramenta,
    args: validacao.args,
    timeoutMs: TIMEOUT_FERRAMENTA,
  })

  return (
    `saída (${resultado.durationMs} ms):\n` +
    (resultado.stdout ?? "").slice(0, OBSERVACAO_MAX) +
    (resultado.stderr ? `\nerro: ${resultado.stderr}` : "")
  )
}
