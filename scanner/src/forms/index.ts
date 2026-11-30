/**
 * Formulários como superfície de ataque.
 *
 * O crawl só entrega links; as vulnerabilidades clássicas (SQLi, XSS,
 * command injection, LFI) ficam em `<form>`. Esta etapa lê as páginas
 * crawleadas e transforma cada formulário em alvo real:
 *
 *  - GET  → URL sintetizada com query (`?id=1&Submit=Submit`) que entra em
 *           `urlsComParametros` e é testada por sqlmap/dalfox/injection;
 *  - POST → alvo com `--data` para sqlmap/commix/dalfox.
 *
 * Nada é enviado com payload destrutivo aqui: só GET/POST com valores
 * padrão para descobrir a superfície. Quem testa injeção é o DAST, sob os
 * gates de sempre.
 */
export { etapaFormularios } from "./etapa"
export type { FormularioPost, FormularioUpload } from "./tipos"
