import { emSegundos } from "./cookies"

describe("emSegundos", () => {
  it.each<[string, number]>([
    ["900", 900],
    ["900s", 900],
    ["15m", 900],
    ["1h", 3600],
    ["2d", 172800],
    ["30d", 2592000],
  ])("converte %s em %i segundos", (entrada, esperado) => {
    expect(emSegundos(entrada)).toBe(esperado)
  })

  it("aceita número diretamente", () => {
    expect(emSegundos(120)).toBe(120)
  })

  it("usa o default (900) para entradas inválidas", () => {
    expect(emSegundos("abc")).toBe(900)
    expect(emSegundos("")).toBe(900)
  })
})
