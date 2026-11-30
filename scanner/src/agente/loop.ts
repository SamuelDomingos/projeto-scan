import { extrairJson, pedirIa } from "../ai"
import { checarCancelamento } from "../cancel"
import { emitirEvento } from "../events"
import { registrarCoverage } from "../graph"
import type { Contexto } from "../pipeline"
import {
  type AcaoAgente,
  type AcaoFim,
  type EstadoAgente,
  type ResultadoAgente,
  novoEstado,
  cookieJar,
} from "./tipos"
import { executarHttp } from "./execucao-http"
import { executarAcaoFerramenta } from "./execucao-ferramenta"
import { executarAcaoAchado, executarAcaoFim } from "./execucao-achado"

const MAX_PASSOS_PADRAO = 10

type ConfigRodarAgente = {
  sistema: string[] | string
  tarefa: string
  maxPassos?: number
  maxFerramentas?: number
  minAcoes?: number
  validarFim?: (fim: AcaoFim, estado: EstadoAgente) => boolean | Promise<boolean>
}

/**
 * Loop do agente: a IA envia uma ação, o executor executa e devolve a
 * observação. Repete até `fim` ou teto de passos.
 */
export async function rodarAgente(
  ctx: Contexto,
  config: ConfigRodarAgente
): Promise<ResultadoAgente | null> {
  const sistemaArray = Array.isArray(config.sistema) ? config.sistema : [config.sistema]
  const { tarefa, maxPassos = MAX_PASSOS_PADRAO, maxFerramentas, minAcoes = 0, validarFim } = config
  const estado = novoEstado(maxFerramentas)
  const historico: string[] = []

  let acoesExecutadas = 0

  for (let passo = 0; passo < maxPassos; passo += 1) {
    await checarCancelamento(ctx.scanId)

    let acao: AcaoAgente
    try {
      const prompt = [
        ...sistemaArray,
        `TAREFA: ${tarefa}`,
        `HISTÓRICO (ação → observação): ${historico.length > 0 ? historico.join(" | ") : "(vazio)"}`,
        `Passo ${passo + 1}/${maxPassos}. Ações executadas: ${acoesExecutadas}.`,
        "Escreva UMA ação JSON. Se terminou, use tipo 'fim'.",
      ].join("\n")

      const resposta = await pedirIa([
        { role: "system", content: sistemaArray.join(" ") },
        { role: "user", content: prompt },
      ])
      const extraído = extrairJson<AcaoAgente>(resposta)
      if (!extraído || !extraído.tipo) {
        historico.push("ERRO: ação inválida da IA.")
        continue
      }
      acao = extraído
    } catch {
      historico.push("ERRO: falha ao obter ação da IA.")
      break
    }

    if (!acao || !acao.tipo) {
      historico.push("ERRO: ação inválida da IA.")
      continue
    }

    let observacao: string
    let fim: AcaoFim | null = null

    switch (acao.tipo) {
      case "http":
        observacao = await executarHttp(ctx, acao, estado)
        acoesExecutadas += 1
        break
      case "ferramenta":
        observacao = await executarAcaoFerramenta(ctx, acao, estado)
        acoesExecutadas += 1
        break
      case "achado":
        observacao = await executarAcaoAchado(ctx, acao, estado)
        break
      case "fim":
        fim = acao
        if (minAcoes > 0 && acoesExecutadas < minAcoes) {
          observacao = `ERRO: fim rejeitado — execute ao menos ${minAcoes} ações antes de encerrar (atual: ${acoesExecutadas}).`
          break
        }
        if (validarFim) {
          const valido = await validarFim(fim, estado)
          if (!valido) {
            observacao = "ERRO: fim rejeitado pela validação personalizada."
            break
          }
        }
        return {
          sucesso: fim.sucesso ?? true,
          cookie: estado.cookies.size > 0 ? cookieJar(estado) : null,
          motivo: await executarAcaoFim(fim, estado),
          credencial: fim.credencial ?? null,
          dados: fim.dados ?? null,
          passos: passo + 1,
          postLogin: estado.postLogin,
          achados: estado.achados,
          historico,
        }
      default:
        observacao = `ERRO: tipo de ação desconhecido`
    }

    historico.push(`[passo ${passo + 1}] ${JSON.stringify(acao)} -> ${observacao}`)
    if (historico.length > 20) historico.shift()
  }

  return {
    sucesso: false,
    cookie: estado.cookies.size > 0 ? cookieJar(estado) : null,
    motivo: "teto de passos atingido",
    credencial: null,
    dados: null,
    passos: maxPassos,
    postLogin: estado.postLogin,
    achados: estado.achados,
    historico,
  }
}

/** Grava cobertura do agente autônomo no banco. */
export async function registrarAgente(
  ctx: Contexto,
  tipo: string,
  resultado: ResultadoAgente,
  mensagem: string
): Promise<void> {
  await registrarCoverage(ctx.scanId, tipo, "tested", mensagem.slice(0, 500))
  await emitirEvento(ctx.scanId, {
    type: "step.completed",
    step: tipo,
    message: mensagem,
    metadata: {
      passos: resultado.passos,
      postLogin: resultado.postLogin,
      achados: resultado.achados.length,
      sucesso: resultado.sucesso,
    },
  })
}
