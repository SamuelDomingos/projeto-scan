export function isSolidColorAvatar(value?: string | null) {
  return (
    (value?.startsWith("#") && /^#[0-9A-Fa-f]{6}$/.test(value)) ||
    value?.startsWith("color:") ||
    false
  )
}

export function getAvatarType(value?: string | null) {
  if (!value) return ""
  if (value.startsWith("/avatars/")) return "preset"
  // Foto customizada: data URL (legado) ou URL do Storage (novo fluxo).
  // As imagens pré-definidas começam com "/" (ex.: /avatars/avatar-1.png).
  if (value.startsWith("data:") || value.startsWith("http")) return "upload"
  if (isSolidColorAvatar(value)) return "color"
  return value
}
