import type { Severidade } from "../contexto"

export type DescobertaExposta = {
  titulo: string
  severidade: Severidade
  cwe: string | null
  descricao: string
  remediacao: string
  passos: string[]
}

export const NOMES_PAINEIS = [
  "admin",
  "administrator",
  "console",
  "dashboard",
  "wp-admin",
  "wp-login.php",
  "login",
  "swagger",
  "swagger-ui",
  "swagger-ui.html",
  "openapi",
  "api-docs",
  "actuator",
  "phpinfo.php",
  "server-status",
  "metrics",
  "debug",
  "graphql",
]

/** Classifica caminhos do ffuf que merecem achado (arquivo exposto ou painel). */
export function classificarDescoberta(url: string): DescobertaExposta | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }

  const caminho = decodeURIComponent(parsed.pathname).toLowerCase()

  if (caminho.includes(".git")) {
    const baseGit = `${parsed.protocol}//${parsed.host}/.git`
    return {
      titulo: `Repositório .git exposto em ${parsed.host}`,
      severidade: "HIGH",
      cwe: "CWE-538",
      descricao: `O servidor entrega conteúdo do diretório .git em ${url}. Isso permite reconstruir o código-fonte e procurar segredos.`,
      remediacao:
        "Remova o diretório .git do webroot, bloqueie o caminho no servidor e rotacione segredos que estavam no código.",
      passos: [
        `Baixe o HEAD do repositório:\n   curl -i "${url}"`,
        'Procure por "ref: refs/" ou por um hash de 40 caracteres na resposta: isso confirma um repositório Git válido.',
        `Opcional: reconstrua o repositório com:\n   git-dumper "${baseGit}" ./repo-${parsed.hostname}`,
      ],
    }
  }

  if (caminho.includes(".env")) {
    return {
      titulo: `Arquivo de ambiente (.env) exposto em ${parsed.host}`,
      severidade: "CRITICAL",
      cwe: "CWE-538",
      descricao: `O servidor entrega o arquivo de ambiente em ${url}, que costuma conter credenciais de banco, chaves de API e tokens.`,
      remediacao:
        "Remova o arquivo do webroot, bloqueie extensões .env no servidor e rotacione todas as credenciais expostas.",
      passos: [
        `Baixe o arquivo de ambiente:\n   curl -i "${url}"`,
        "Procure por variáveis sensíveis em maiúsculas, como DB_PASSWORD=, API_KEY=, SECRET= e TOKEN=.",
        "Se houver credencial válida, não a use fora de ambiente autorizado: registre a exposição e solicite rotação.",
      ],
    }
  }

  if (caminho.includes(".htpasswd") || caminho.includes(".htaccess")) {
    return {
      titulo: `Arquivo de configuração Apache exposto em ${parsed.host}`,
      severidade: "HIGH",
      cwe: "CWE-538",
      descricao: `O servidor entrega ${url}, que pode revelar usuários, hashes de senha ou regras internas.`,
      remediacao:
        "Bloqueie arquivos .htpasswd/.htaccess no servidor web e rotacione as credenciais listadas.",
      passos: [
        `Baixe o arquivo:\n   curl -i "${url}"`,
        "Procure por pares usuario:hash (bcrypt/apr1) ou por regras internas de autenticação.",
      ],
    }
  }

  if (
    caminho.includes(".aws") ||
    caminho.includes(".ssh") ||
    caminho.includes("id_rsa")
  ) {
    return {
      titulo: `Credencial de infraestrutura exposta em ${parsed.host}`,
      severidade: "CRITICAL",
      cwe: "CWE-538",
      descricao: `O servidor entrega ${url}, com aparência de credencial de nuvem/chave SSH.`,
      remediacao:
        "Remova o arquivo do webroot, revogue a chave e rotacione as credenciais imediatamente.",
      passos: [
        `Baixe o arquivo:\n   curl -i "${url}"`,
        "Confirme o formato (aws_access_key_id, BEGIN OPENSSH PRIVATE KEY) sem copiar o segredo.",
        "Revogue a credencial no provedor e registre a exposição.",
      ],
    }
  }

  if (caminho.includes(".svn")) {
    return {
      titulo: `Metadados SVN expostos em ${parsed.host}`,
      severidade: "HIGH",
      cwe: "CWE-538",
      descricao: `O servidor entrega o diretório .svn em ${url}, permitindo reconstruir código-fonte.`,
      remediacao:
        "Remova diretórios .svn do webroot, bloqueie o caminho e rotacione segredos do código.",
      passos: [
        `Baixe o arquivo de metadados:\n   curl -i "${url}"`,
        "Procure por entradas de versionamento e caminhos de código-fonte.",
      ],
    }
  }

  if (
    caminho.endsWith("package.json") ||
    caminho.endsWith("composer.lock") ||
    caminho.endsWith("dockerfile") ||
    caminho.endsWith("docker-compose.yml")
  ) {
    return {
      titulo: `Metadados de build expostos em ${parsed.host}`,
      severidade: "MEDIUM",
      cwe: "CWE-538",
      descricao: `O servidor entrega ${url}, revelando dependências e configuração de build.`,
      remediacao:
        "Remova arquivos de build/dependências do webroot e publique apenas assets compilados.",
      passos: [
        `Baixe o arquivo:\n   curl -i "${url}"`,
        "Procure por versões de dependências, scripts internos e nomes de serviços.",
      ],
    }
  }

  if (caminho.includes(".ds_store")) {
    return {
      titulo: `Metadados macOS expostos em ${parsed.host}`,
      severidade: "LOW",
      cwe: "CWE-538",
      descricao: `O servidor entrega .DS_Store em ${url}, expondo nomes de arquivos do diretório.`,
      remediacao: "Bloqueie .DS_Store no servidor e remova o arquivo do webroot.",
      passos: [
        `Baixe o arquivo:\n   curl -i "${url}"`,
        "Procure por nomes de arquivos e diretórios internos na resposta.",
      ],
    }
  }

  if (
    /\.(zip|tar|tgz|gz|bak|sql|old)$/.test(caminho) ||
    caminho.includes("backup")
  ) {
    return {
      titulo: `Backup exposto em ${parsed.host}`,
      severidade: "HIGH",
      cwe: "CWE-530",
      descricao: `O servidor entrega um possível backup em ${url}, que pode conter código, banco ou credenciais.`,
      remediacao:
        "Remova o backup do webroot, armazene cópias fora da área pública e rotacione segredos contidos nele.",
      passos: [
        `Baixe o arquivo:\n   curl -i "${url}"`,
        "Confirme o Content-Type e a assinatura do arquivo (PK para zip, 1f 8b para gzip).",
        "Liste o conteúdo apenas em ambiente autorizado para identificar dados sensíveis.",
      ],
    }
  }

  const segmentos = caminho.split("/").filter(Boolean)
  const ehPainel = segmentos.some((segmento) =>
    NOMES_PAINEIS.some(
      (nome) => segmento === nome || segmento.startsWith(`${nome}.`)
    )
  )

  if (ehPainel) {
    return {
      titulo: `Painel administrativo exposto em ${parsed.host}`,
      severidade: "MEDIUM",
      cwe: "CWE-200",
      descricao: `O caminho ${url} respondeu como existente e parece ser painel administrativo, documentação ou console de diagnóstico.`,
      remediacao:
        "Restrinja o caminho a rede interna/VPN, exija autenticação forte e remova consoles de diagnóstico da exposição pública.",
      passos: [
        `Confirme o caminho:\n   curl -i "${url}"`,
        "Procure por formulário de login, nome do painel, \"swagger\" ou \"actuator\" na resposta.",
        "Se a resposta for 401/403, confirme que o caminho existe mas está protegido.",
      ],
    }
  }

  return null
}
