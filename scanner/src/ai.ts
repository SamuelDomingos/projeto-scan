/**
 * Cliente do endpoint OpenAI-compatível (AI_BASE_URL / AI_API_KEY / AI_MODEL).
 *
 * Regras do motor:
 *  - a IA só sugere: nada aqui executa ferramenta, escreve banco ou decide
 *    escopo sozinho;
 *  - toda chamada falha aberto: sem rede, sem chave ou resposta inválida
 *    devolvem null e o pipeline continua com a regra fixa;
 *  - prompt e resposta são limitados em tamanho para caber no orçamento.
 */
import { config } from "./config"

export type MensagemIa = {
  role: "system" | "user" | "assistant"
  content: string
}

const LIMITE_RESPOSTA = 1_600

export function iaDisponivel(): boolean {
  return Boolean(config.ai.baseUrl && config.ai.apiKey)
}

/** Chama o chat/completions e devolve o texto, ou null em qualquer falha. */
export async function pedirIa(
  mensagens: MensagemIa[],
  opcoes?: { maxTokens?: number }
): Promise<string | null> {
  if (!iaDisponivel()) return null

  const controlador = new AbortController()
  const timer = setTimeout(() => controlador.abort(), config.ai.timeoutMs)

  try {
    const resposta = await fetch(`${config.ai.baseUrl}/chat/completions`, {
      method: "POST",
      signal: controlador.signal,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: config.ai.model,
        messages: mensagens,
        temperature: 0.2,
        max_tokens: opcoes?.maxTokens ?? 700,
      }),
    })

    if (!resposta.ok) return null

    const json = (await resposta.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const texto = json.choices?.[0]?.message?.content ?? ""
    return texto.trim() ? texto.trim().slice(0, LIMITE_RESPOSTA) : null
  } catch {
    // Timeout, rede ou JSON inválido: falha aberto, sem derrubar o scan.
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Extrai o primeiro JSON (objeto ou array) de uma resposta em texto. Aceita
 * cercas de ```json e texto ao redor — modelos constumam comentar a saída.
 */
export function extrairJson<T>(texto: string | null): T | null {
  if (!texto) return null

  const limpo = texto
    .replace(/```(?:json)?/gi, "")
    .trim()

  const inicioObj = limpo.indexOf("{")
  const inicioArr = limpo.indexOf("[")
  const inicio =
    inicioObj < 0 ? inicioArr : inicioArr < 0 ? inicioObj : Math.min(inicioObj, inicioArr)
  if (inicio < 0) return null

  const abertura = limpo[inicio]
  const fechamento = abertura === "{" ? "}" : "]"
  const fim = limpo.lastIndexOf(fechamento)
  if (fim <= inicio) return null

  try {
    return JSON.parse(limpo.slice(inicio, fim + 1)) as T
  } catch {
    return null
  }
}
