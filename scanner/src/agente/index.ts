/**
 * Executor de agente: a IA escreve UMA ação por vez em JSON e este módulo
 * valida e executa. A IA nunca ganha shell nem acesso livre:
 *
 *  - `http`      → GET/POST só em URL no escopo do scan, cookie jar gerenciado
 *                  pelo executor (a IA vê nomes, não pode inventar host);
 *  - `ferramenta`→ só binário da allowlist do runner, argumentos validados
 *                  (sem shell, sem escrita fora do diretório do scan, URL em
 *                  escopo, teto de execuções por scan e gates de intensidade);
 *  - `achado`    → reporta vulnerabilidade observada de fato: exige evidência
 *                  real da rodada, severidade válida, URL em escopo e teto de
 *                  registros; o achado passa pela triagem/dedupe do motor;
 *  - `fim`       → encerra com sucesso/falha e um motivo.
 *
 * O histórico completo (ação → observação) volta para o modelo na próxima
 * rodada, então ele decide o próximo passo com base na resposta real.
 */
export { rodarAgente, registrarAgente } from "./loop"
export { cookieJar } from "./tipos"
export type {
  AcaoAchado,
  AcaoAgente,
  AcaoFerramenta,
  AcaoFim,
  AcaoHttp,
  ResultadoAgente,
} from "./tipos"
