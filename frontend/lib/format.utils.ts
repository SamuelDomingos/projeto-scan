export function formatCNPJ(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 14)

  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2")
}

export function formatCEP(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8)

  return digits.replace(/^(\d{5})(\d)/, "$1-$2")
}

export function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11)

  if (digits.length <= 10) {
    return digits
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d)/, "$1-$2")
  }

  return digits
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d)/, "$1-$2")
}

export function formatValue(value: number) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("pt-BR").format(value)
}

// Dispara o download de um Blob no navegador (cria/revoga a object URL).
export function downloadBlob(blob: Blob, filename: string): void {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value))
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-"
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value))
}

export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return "-"
  // "2006-11-09" → "09/11/2006" sem problemas de timezone
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) return `${match[3]}/${match[2]}/${match[1]}`
  const date = new Date(value)
  if (isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date)
}

export const shortenKey = (key: string): string => {
  if (!key || key.length <= 15) return key
  return `...${key.slice(-12)}`
}

// Extrai chaves de acesso (44 dígitos) de um texto livre, sem repetições.
export function extrairChavesAcesso(texto: string): string[] {
  const matches = texto.match(/\d{44}/g)
  return matches ? Array.from(new Set(matches)) : []
}
