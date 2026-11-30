import type { FindingResumo } from "../../db"

// ---------------------------------------------------------------------------
// Correlação: regras determinísticas sobre os achados já gravados
// ---------------------------------------------------------------------------

export type RegraCorrelacao = {
  nome: string
  relation: string
  termosA: string[]
  termosB: string[]
  rationale: string
  cwe: string
}

export const REGRAS_CORRELACAO: RegraCorrelacao[] = [
  {
    nome: "exposicao-segredo",
    relation: "expoe-segredo",
    termosA: [".git", ".env", "backup", "arquivo exposto", "exposição de arquivo"],
    termosB: ["secret", "segredo", "api key", "api_key", "token", "credencial"],
    rationale:
      "Arquivo de versionamento/configuração ou backup exposto pode revelar segredos e permitir acesso interno.",
    cwe: "CWE-538",
  },
  {
    nome: "cors-sessao",
    relation: "permite-roubo-sessao",
    termosA: ["cors", "cross-origin", "access-control-allow-origin"],
    termosB: [
      "cookie",
      "session",
      "sessão",
      "credentials",
      "credencial",
      "jwt",
      "token",
      "authorization",
    ],
    rationale:
      "Política CORS permissiva somada a cookie/JWT de sessão permite roubo de sessão cross-origin.",
    cwe: "CWE-942",
  },
  {
    nome: "jwt-fraco",
    relation: "permite-forjar-token",
    termosA: ["jwt", "alg none", "segredo fraco", "weak secret", "hs256"],
    termosB: [
      "endpoint autenticado",
      "authenticated",
      "autenticad",
      "rota protegida",
      "api autenticada",
    ],
    rationale:
      "Segredo JWT fraco permite forjar token válido e acessar endpoint autenticado.",
    cwe: "CWE-347",
  },
  {
    nome: "banco-exposto",
    relation: "permite-exfiltrar-dados",
    termosA: [
      "mysql",
      "postgres",
      "postgresql",
      "mongo",
      "redis",
      "3306",
      "5432",
      "27017",
      "6379",
      "banco exposto",
      "database exposto",
    ],
    termosB: [
      "credencial padrão",
      "default credential",
      "senha padrão",
      "credencial vazada",
      "vazamento de credencial",
      "weak password",
    ],
    rationale:
      "Porta de banco exposta combina com credencial padrão ou vazada para permitir exfiltração de dados.",
    cwe: "CWE-306",
  },
  {
    nome: "sqli-banco-exposto",
    relation: "permite-exfiltrar-dados",
    termosA: ["injeção sql", "sql injection", "injetável"],
    termosB: [
      "mysql",
      "postgres",
      "postgresql",
      "mongo",
      "redis",
      "3306",
      "5432",
      "27017",
      "6379",
      "banco exposto",
    ],
    rationale:
      "Injeção SQL confirmada somada a um banco exposto na rede amplia o impacto: dá para ler e alterar dados diretamente.",
    cwe: "CWE-89",
  },
  {
    nome: "servicos-dados-expostos",
    relation: "aumenta-superficie",
    termosA: ["ftp exposto", "telnet exposto"],
    termosB: [
      "mysql exposto",
      "postgres exposto",
      "mongo exposto",
      "redis exposto",
      "3306",
      "5432",
      "6379",
      "27017",
    ],
    rationale:
      "Serviços de dados expostos no mesmo host sem camada de rede permitem leitura direta e movimentação lateral.",
    cwe: "CWE-284",
  },
  {
    nome: "sourcemap-segredo",
    relation: "expoe-codigo",
    termosA: ["source map", "sourcemap", "sources"],
    termosB: [
      "segredo",
      "credencial",
      "senha",
      "token",
      "api key",
      "api_key",
      "chave",
      "secret",
    ],
    rationale:
      "Source map exposto revela o código-fonte original e, quando há segredo/credencial nos achados, amplia o caminho para acesso interno.",
    cwe: "CWE-540",
  },
  {
    nome: "bucket-segredo",
    relation: "expoe-dados",
    termosA: ["bucket s3", "s3 público", "s3 publico", "listbucketresult"],
    termosB: [
      "segredo",
      "credencial",
      "senha",
      "token",
      "api key",
      "api_key",
      "chave",
      "secret",
      "credencial exposta",
    ],
    rationale:
      "Bucket S3 público com listagem combinado a segredo/credencial exposto permite baixar dados e escalar acesso.",
    cwe: "CWE-284",
  },
  {
    nome: "templating-xss",
    relation: "escala-para-xss",
    termosA: ["ssti", "htmli", "html injection", "injeção de template", "template injection"],
    termosB: ["xss", "cross-site scripting"],
    rationale:
      "Injeção de template/HTML somada a XSS escala para execução no navegador da vítima dentro da aplicação.",
    cwe: "CWE-79",
  },
  {
    nome: "graphql-endpoint-auth",
    relation: "expande-superficie-autenticada",
    termosA: ["graphql introspection", "introspecção graphql", "__schema"],
    termosB: [
      "endpoint autenticado",
      "authenticated",
      "autenticad",
      "rota protegida",
      "api autenticada",
    ],
    rationale:
      "Introspecção GraphQL habilitada em aplicação com endpoint autenticado expõe o modelo de dados para abuso de queries.",
    cwe: "CWE-200",
  },
]

export function textoDoFinding(finding: FindingResumo): string {
  // Só título/URL/ativo: descrição longa gerava casamento falso entre classes.
  return [finding.title, finding.url ?? "", finding.asset ?? ""]
    .join(" ")
    .toLowerCase()
}

export function combinaTermos(finding: FindingResumo, termos: string[]): boolean {
  const texto = textoDoFinding(finding)
  return termos.some((termo) => texto.includes(termo.toLowerCase()))
}
