/**
 * O `output: "standalone"` gera `.next/standalone/server.js` sem os assets
 * estáticos. Sem copiar `.next/static` e `public`, o HTML responde mas o
 * navegador recebe 404 nos chunks e a página fica "carregando" para sempre.
 */
import { cpSync, existsSync, mkdirSync } from "node:fs"
import { dirname } from "node:path"

const destinoStatic = ".next/standalone/.next/static"

if (existsSync(".next/static")) {
  mkdirSync(dirname(destinoStatic), { recursive: true })
  cpSync(".next/static", destinoStatic, { recursive: true })
}

if (existsSync("public")) {
  cpSync("public", ".next/standalone/public", { recursive: true })
}

console.log("[standalone] assets copiados para .next/standalone")
