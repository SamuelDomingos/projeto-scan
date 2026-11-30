export type Artefato =
  | "url_param"
  | "form_post"
  | "html"
  | "js"
  | "cookie"
  | "header"
  | "graphql"
  | "bucket"
  | "porta"
  | "credencial"
  | "credencial2"
  | "upload"
  | "browser"

export type Tecnica = {
  id: string
  nome: string
  classe: string
  cwe?: string
  exige: Artefato[]
  ferramenta: string
  gate?: "aggressive"
  custo?: 1 | 2 | 3
  /** Precisa de caso de teste humano (2 contas, modelo do app, corrida). */
  manual?: string
}

export type StatusTecnica = "tested" | "clean" | "skipped"

export type LinhaMatriz = {
  id: string
  nome: string
  classe: string
  cwe?: string
  status: StatusTecnica
  motivo: string
}

export const MOTIVO_ARTEFATO: Record<Artefato, string> = {
  url_param: "nenhuma URL com parâmetro",
  form_post: "nenhum formulário POST",
  html: "nenhuma página HTML",
  js: "nenhum script JS em escopo",
  cookie: "nenhum cookie de sessão",
  header: "nenhuma resposta HTTP",
  graphql: "nenhum endpoint GraphQL",
  bucket: "nenhum bucket referenciado",
  porta: "nenhuma porta aberta",
  credencial: "nenhuma sessão autenticada",
  credencial2: "nenhuma segunda conta de teste (IDOR/autorização)",
  upload: "nenhum formulário com upload",
  browser: "Chromium indisponível na imagem",
}
