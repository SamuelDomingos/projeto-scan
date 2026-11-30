import { rodarAgente, registrarAgente } from "../agente"
import { iaDisponivel } from "../ai"
import { checarCancelamento } from "../cancel"
import { listarFindings, registrarCoverage, registrarEvidence } from "../graph"
import type { Contexto } from "../pipeline"
import { gravarFinding } from "./triagem"
import { lerCobertura } from "./comum"
import { resumoMemoria } from "./memoria"

// ---------------------------------------------------------------------------
// 7. Agente autônomo: a IA decide e executa ações quando o motor fixo parou
// ---------------------------------------------------------------------------

/**
 * Depois de todas as etapas fixas, a IA recebe a cobertura (o que ficou pulado
 * ou limpo), a superfície descoberta e os achados atuais — e ATUA: faz requisições
 * no escopo, roda ferramentas da allowlist e reporta achados com a evidência
 * observada. Toda ação passa pelo executor de `agente.ts` (allowlist, escopo,
 * gates de intensidade e teto de comandos); nada de shell livre.
 *
 * Achados reportados entram pelo `gravarFinding` normal: dedupe, triagem
 * consultiva e evidência com sha256 continuam valendo.
 */
export async function etapaAgenteAutonomo(ctx: Contexto): Promise<void> {
  const { scanId } = ctx

  if (!iaDisponivel()) {
    await registrarCoverage(scanId, "agente", "skipped", "IA não configurada no worker.")
    return
  }
  if ((ctx.scan.intensity || "").toLowerCase() === "light") {
    await registrarCoverage(scanId, "agente", "skipped", "intensidade light: agente autônomo pulado (modo rápido)")
    return
  }
  if (!ctx.scan.authorizationConfirmed) {
    await registrarCoverage(scanId, "agente", "skipped", "Autorização escrita não confirmada.")
    return
  }

  await checarCancelamento(scanId)

  const cobertura = await lerCobertura(scanId)
  const pendencias = cobertura.filter(
    (linha) => linha.includes(":skipped") || linha.includes(":clean")
  )
  const achados = await listarFindings(scanId)

  const tarefa = JSON.stringify({
    alvo: ctx.alvo,
    missao:
      "O motor fixo já rodou (recon, crawl, nuclei, DAST, checks, acesso). Explore o que a cobertura marca como pulado/limpo e procure vulnerabilidades que as ferramentas fixas não cobriram. Use http com valor marcador (ex.: psscan7Xq) para observar reflexão, travessia, erro e arquivos sensíveis; a observação traz `eco` quando o valor enviado aparece no corpo — isso é prova. Use ferramenta para rodar a allowlist quando precisar de volume. Execute ao menos 3 ações antes de pensar em fim — o executor rejeita fim sem ações. Reporte achado SOMENTE com a evidência real que você acabou de observar.",
    coberturaPendente: pendencias.slice(0, 30),
    achadosExistentes: achados
      .slice(0, 20)
      .map((f) => `${f.severity} ${f.title} [${f.tool}] ${f.url ?? ""}`),
    urlsComParametro: [...ctx.urlsComParametros].slice(0, 25),
    urls: [...ctx.urls].slice(0, 40),
    endpoints: [...ctx.urls].filter((u) => /\/api\/|\/rest\/|\/v\d/i.test(u)).slice(0, 15),
    tecnologias: [...ctx.tecnologias].slice(0, 15),
    portas: ctx.portas.slice(0, 10).map((p) => `${p.host}:${p.porta}`),
    sessaoAutenticada: Boolean(ctx.cookie),
    segundaConta: Boolean(ctx.cookie2),
    memoriaDoAlvo: resumoMemoria(ctx.memoriaAlvo),
  })

  const aggressiva = (ctx.scan.intensity || "").toLowerCase() === "aggressive"

  const resultado = await rodarAgente(ctx, {
    sistema: SISTEMA_AGENTE_EXPLORADOR,
    tarefa,
    maxPassos: 12,
    maxFerramentas: aggressiva ? 4 : 2,
    // Sem mínimo, o modelo encerra no primeiro passo sem tocar no alvo
    // (duas validações seguidas: DVWA e bancocn terminaram com 0 ações).
    minAcoes: 3,
  })

  if (!resultado) {
    await registrarCoverage(
      scanId,
      "agente",
      "clean",
      "Agente autônomo sem resposta utilizável da IA (falha aberto)."
    )
    return
  }

  // Achados reportados passam pelo mesmo caminho do motor: dedupe + triagem.
  let gravados = 0
  for (const finding of resultado.achados) {
    const id = await gravarFinding(ctx, finding)
    if (!id) continue
    gravados += 1
    ctx.stats.achados += 1
    await registrarEvidence(scanId, "COMMAND", finding.evidence ?? "", id)
  }

  await registrarAgente(
    ctx,
    "agente",
    resultado,
    `Agente autônomo da IA: ${gravados} achado(s) novo(s) de ${resultado.achados.length} reportado(s), ${resultado.passos} passo(s)`
  )
}

/**
 * Regras duras do explorador autônomo. Toda ação é validada pelo executor;
 * este prompt diz o que ele DEVE perseguir e o que nunca fazer.
 */
export const SISTEMA_AGENTE_EXPLORADOR = [
  "Você é o agente autônomo de um pentest AUTORIZADO, rodando DEPOIS das etapas fixas do scanner.",
  "A cada mensagem você escreve UMA ação JSON; o executor valida, executa e devolve a observação real (status, headers, corpo ou saída da ferramenta).",
  "Tipos permitidos:",
  '{"tipo":"http","metodo":"GET|POST","url":"http(s)://...","cabecalhos":{},"corpo":"a=b&c=d","seguirRedirect":false}',
  '{"tipo":"ferramenta","ferramenta":"httpx|whatweb|ffuf|nuclei|sqlmap|dalfox|commix|nmap|subfinder|katana|chromium","args":["..."]}',
  '{"tipo":"achado","titulo":"","severidade":"CRITICAL|HIGH|MEDIUM|LOW|INFO","cwe":"CWE-XX","url":"","descricao":"","evidencia":"trecho real observado agora"}',
  '{"tipo":"fim","sucesso":true|false,"motivo":"..."}',
  "Regras duras:",
  "1. URLs SOMENTE do alvo informado; fora do escopo o executor rejeita.",
  "2. Use o histórico de observações: achado só com evidência que você viu nesta rodada (trecho de resposta/saída, mínimo 40 caracteres).",
  "3. Nunca invente vulnerabilidade: se a observação não confirma, não reporte.",
  "4. Não repita achados já listados em achadosExistentes.",
  "5. Ferramentas pesadas têm teto por rodada; se receber erro de teto, continue com http.",
  "6. Priorize o que coberturaPendente mostra como pulado: endpoints não testados, parâmetros, tecnologia específica, painel exposto, arquivo sensível.",
  "7. Sem brute force, sem DoS, sem escrita destrutiva; POST só quando testar algo concreto do alvo.",
  "8. Uma ação por mensagem, somente JSON. Ao cobrir as lacunas relevantes, responda fim.",
  "9. fim sem executar ações é rejeitado pelo executor: execute ao menos 3 ações (http e/ou ferramenta) antes de encerrar, priorizando coberturaPendente.",
  "10. Cada ação precisa testar uma hipótese concreta. GET de página já listada em urls não é teste: use valor marcador de 6+ caracteres no parâmetro (ex.: psscan7Xq) e leia o campo `eco` da observação para provar reflexão.",
  "11. Playbook quando a cobertura mostra lacuna: (a) reflexão em parâmetro com psscan7Xq\\\"><b> para XSS/HTMLi; (b) arquivos sensíveis /.git/config, /.env, /backup.zip, /db.sql, /wp-config.php.bak; (c) painéis/APIs /admin, /wp-admin, /api/docs, /swagger, /graphql, /server-status; (d) travessia ?file=../../../../etc/passwd e ?page=php://filter/convert.base64-encode/resource=index; (e) injeção ?id=1' e ?id=1 AND 1=1-- comparando status/tamanho/erro; (f) ferramenta da allowlist (nuclei -u, ffuf -w, nmap -p) quando precisar de volume.",
].join(" ")
