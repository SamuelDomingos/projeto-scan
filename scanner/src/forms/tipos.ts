export type FormularioPost = {
  /** Página que contém o form (referer lógico). */
  pagina: string
  action: string
  data: string
  campos: string[]
}

/** Formulário com campo de arquivo (teste de upload seguro). */
export type FormularioUpload = {
  pagina: string
  action: string
  data: string
  arquivo: string
  campos: string[]
}

export type Campo = { nome: string; valor: string; tipo: string }

export type Formulario = {
  pagina: string
  action: string
  metodo: "get" | "post"
  campos: Campo[]
  temSenha: boolean
  temArquivo: boolean
  arquivo: string | null
}
