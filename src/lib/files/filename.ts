const MAX_LENGTH = 120

/**
 * Make a user-supplied file name safe to offer as a download: no folders, control
 * characters or characters Windows rejects, and a sensible length. Keeps the extension.
 */
export function safeFilename(name: string, fallback = "file"): string {
  const base = name.split(/[\\/]/).pop() ?? ""
  let cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/[. ]+$/, "")
  if (!cleaned) cleaned = fallback

  if (cleaned.length > MAX_LENGTH) {
    const dot = cleaned.lastIndexOf(".")
    const ext = dot > 0 && cleaned.length - dot <= 10 ? cleaned.slice(dot) : ""
    cleaned = cleaned.slice(0, MAX_LENGTH - ext.length) + ext
  }
  return cleaned
}

/** "report.final.json" + ".yaml" → "report.final.yaml"; "notes" + ".yaml" → "notes.yaml". */
export function replaceExtension(name: string, extension: string): string {
  const safe = safeFilename(name)
  const dot = safe.lastIndexOf(".")
  const stem = dot > 0 ? safe.slice(0, dot) : safe
  return safeFilename(`${stem}${extension}`)
}
