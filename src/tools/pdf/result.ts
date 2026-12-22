export type PdfInput = { name: string; bytes: Uint8Array }
export type PdfOutput = { name: string; bytes: Uint8Array }

export type PdfResult =
  { ok: true; files: PdfOutput[]; note?: string } | { ok: false; error: string }

/** "Report.final.pdf" → "Report.final" */
export function stemOf(name: string): string {
  const dot = name.lastIndexOf(".")
  return dot > 0 ? name.slice(0, dot) : name || "document"
}
