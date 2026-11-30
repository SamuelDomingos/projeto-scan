import { chaveAchado } from "./fingerprint"

describe("chaveAchado", () => {
  it("normaliza host e números do título", () => {
    const a = chaveAchado({
      tool: "nuclei",
      title: "Exposição em exemplo.com 1",
      cwe: "CWE-200",
    })
    const b = chaveAchado({
      tool: "nuclei",
      title: "Exposição em outro.com 42",
      cwe: "CWE-200",
    })
    expect(a).toBe(b)
  })

  it("separa tools e CWEs diferentes", () => {
    expect(
      chaveAchado({ tool: "sqlmap", title: "SQL Injection", cwe: "CWE-89" })
    ).not.toBe(
      chaveAchado({ tool: "dalfox", title: "SQL Injection", cwe: "CWE-89" })
    )
  })

  it("agente: título reescrito não vira achado novo", () => {
    const a = chaveAchado({
      tool: "agente-ia",
      title: "SQL Injection em cat.php (id)",
      cwe: "CWE-89",
      url: "http://www.exemplo.com/cat.php?id=psscan7Xq",
    })
    const b = chaveAchado({
      tool: "agente-ia",
      title: "SQL Injection em cat.php via parâmetro id",
      cwe: "CWE-89",
      url: "http://www.exemplo.com/cat.php?id=9",
    })
    expect(a).toBe(b)
    expect(a).toBe("agente-ia|CWE-89|www.exemplo.com/cat.php")
  })

  it("agente: caminho diferente continua separado", () => {
    const base = {
      tool: "agente-ia",
      title: "SQL Injection",
      cwe: "CWE-89",
    }
    expect(
      chaveAchado({ ...base, url: "http://exemplo.com/cat.php?id=1" })
    ).not.toBe(chaveAchado({ ...base, url: "http://exemplo.com/login.php?id=1" }))
  })
})
