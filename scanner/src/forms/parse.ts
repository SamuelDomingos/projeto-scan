import { atributosDaTag } from "./comum"
import type { Campo, Formulario } from "./tipos"

const MAX_CAMPOS = 10

/** Campos que não são entrada de ataque (submit entra: DVWA valida `Submit`). */
const TIPOS_IGNORADOS = new Set(["button", "reset", "image", "file", "password"])

export function extrairFormularios(html: string, base: string): Formulario[] {
  const formularios: Formulario[] = []
  const padraoForm = /<form\b[^>]*>[\s\S]*?<\/form>/gi
  let bloco: RegExpExecArray | null

  while ((bloco = padraoForm.exec(html))) {
    const trecho = bloco[0]
    const tagAbertura = trecho.slice(0, trecho.indexOf(">") + 1)
    const attrs = atributosDaTag(tagAbertura)

    let action: string
    try {
      action = new URL(attrs.action || base, base).toString()
    } catch {
      continue
    }
    if (new URL(action).hostname !== new URL(base).hostname) continue
    if (action.includes("#")) action = action.split("#")[0] ?? action

    const campos: Campo[] = []
    let temSenha = false
    let temArquivo = false
    let arquivo: string | null = null

    const padraoInput = /<input\b[^>]*>/gi
    let entrada: RegExpExecArray | null
    while ((entrada = padraoInput.exec(trecho))) {
      const a = atributosDaTag(entrada[0])
      if (!a.name) continue
      const tipo = (a.type ?? "text").toLowerCase()
      if (tipo === "password") temSenha = true
      if (tipo === "file") {
        temArquivo = true
        arquivo = arquivo ?? a.name
      }
      if (TIPOS_IGNORADOS.has(tipo)) continue
      campos.push({ nome: a.name, valor: a.value ?? "", tipo })
    }

    // <select> vira campo com a primeira opção (ex.: DVWA File Inclusion).
    const padraoSelect = /<select\b[^>]*>[\s\S]*?<\/select>/gi
    let seletor: RegExpExecArray | null
    while ((seletor = padraoSelect.exec(trecho))) {
      const tag = seletor[0].slice(0, seletor[0].indexOf(">") + 1)
      const attrsSelect = atributosDaTag(tag)
      if (!attrsSelect.name) continue
      const opcao = /<option\b[^>]*value\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(seletor[0])
      campos.push({
        nome: attrsSelect.name,
        valor: opcao?.[1] ?? opcao?.[2] ?? "",
        tipo: "select",
      })
    }

    // <textarea> vira campo de texto livre.
    const padraoTextarea = /<textarea\b[^>]*>/gi
    let area: RegExpExecArray | null
    while ((area = padraoTextarea.exec(trecho))) {
      const a = atributosDaTag(area[0])
      if (!a.name) continue
      campos.push({ nome: a.name, valor: "", tipo: "textarea" })
    }

    // Botões de submit com name também precisam ir no corpo em muitos apps.
    const padraoBotao = /<button\b[^>]*>/gi
    let botao: RegExpExecArray | null
    while ((botao = padraoBotao.exec(trecho))) {
      const a = atributosDaTag(botao[0])
      if (!a.name || (a.type ?? "").toLowerCase() === "reset") continue
      campos.push({ nome: a.name, valor: a.value ?? "", tipo: "submit" })
    }

    if (campos.length === 0) continue

    formularios.push({
      pagina: base,
      action,
      metodo: (attrs.method ?? "get").toLowerCase() === "post" ? "post" : "get",
      campos: campos.slice(0, MAX_CAMPOS),
      temSenha,
      temArquivo,
      arquivo,
    })
  }

  return formularios
}
