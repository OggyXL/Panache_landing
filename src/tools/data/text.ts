/** Remove a UTF-8 byte order mark, which JSON.parse and YAML treat as content. */
export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/**
 * Decode file bytes as text. UTF-8 is tried first; files saved by older Windows programs
 * (often CSV exports) fall back to Windows-1252, and the caller is told.
 */
export function decodeText(bytes: Uint8Array): {
  text: string
  encoding: "utf-8" | "windows-1252"
} {
  try {
    return {
      text: stripBom(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
      encoding: "utf-8",
    }
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" }
  }
}

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length
}
