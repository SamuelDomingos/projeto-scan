import { scanCancelado } from "./db"

/** Erro de cancelamento: o pipeline trata como encerramento, não como falha. */
export class CanceladoError extends Error {
  constructor() {
    super("Scan cancelado pela conta")
    this.name = "CanceladoError"
  }
}

export async function checarCancelamento(scanId: string): Promise<void> {
  if (await scanCancelado(scanId)) throw new CanceladoError()
}
