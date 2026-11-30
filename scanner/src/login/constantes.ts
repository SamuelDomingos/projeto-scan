export const ROTAS_LOGIN = [
  "/login",
  "/login.php",
  "/signin",
  "/user/login",
  "/wp-login.php",
  "/dvwa/login.php",
  "/auth/login",
  "/admin/login",
]

/** Pares padrão de laboratório: teto fixo, uma tentativa cada. */
export const PARES_PADRAO: Array<[string, string]> = [
  ["admin", "password"],
  ["admin", "admin"],
  ["admin", "123456"],
  ["root", "root"],
  ["test", "test"],
]

export const MAX_TENTATIVAS = 5
export const MAX_CANDIDATAS = 8
export const TIMEOUT = 8_000

export const MARCADORES_FALHA = [
  "login failed",
  "invalid credentials",
  "incorrect password",
  "authentication failed",
  "wrong password",
  "usuário ou senha inválidos",
  "credenciais inválidos",
  "credenciais inválidas",
  "senha incorreta",
]
