import { FORMATS } from "@/tools/formats"
import type { FileFormat } from "@/tools/types"

/** Bytes read from the start of a file to identify it. TAR's marker sits at offset 257. */
export const SNIFF_BYTES = 512

const TEXT_FORMATS: FileFormat[] = ["json", "yaml", "csv", "tsv"]
const ZIP_CONTAINERS: FileFormat[] = ["docx", "xlsx", "pptx", "odt", "ods", "odp", "zip"]

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false
  return signature.every((b, i) => bytes[offset + i] === b)
}

function ascii(text: string): number[] {
  return [...text].map((c) => c.charCodeAt(0))
}

/**
 * Identify a binary format from its first bytes. Returns null for formats without a
 * signature (plain-text formats) and for anything unknown. DOCX, XLSX, PPTX, ODT, ODS and ODP
 * are ZIP containers, so they all sniff as "zip"; the server checks their contents.
 */
export function sniffFormat(bytes: Uint8Array): FileFormat | null {
  if (startsWith(bytes, ascii("%PDF-"))) return "pdf"
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png"
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg"
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "webp"
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0x50, 0x4b, 0x05, 0x06]))
    return "zip"
  if (startsWith(bytes, ascii("ustar"), 257)) return "tar"
  return null
}

/** The format a file name claims, from its extension. */
export function formatFromName(name: string): FileFormat | null {
  const dot = name.lastIndexOf(".")
  if (dot < 0) return null
  const ext = name.slice(dot).toLowerCase()
  const match = (Object.keys(FORMATS) as FileFormat[]).find((f) =>
    FORMATS[f].extensions.includes(ext),
  )
  return match ?? null
}

/** Whether the bytes look like text (no NUL bytes, valid UTF-8). */
export function looksLikeText(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false
  try {
    // Trim a possibly cut multi-byte character at the end of the sample.
    new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, bytes.length - 3))
    return true
  } catch {
    return false
  }
}

/**
 * Decide what a file really is from its content, using the extension only where content
 * can't tell: plain-text formats, and the ZIP-based office formats.
 */
export function detectFormat(bytes: Uint8Array, name: string): FileFormat | null {
  const claimed = formatFromName(name)
  const sniffed = sniffFormat(bytes)
  if (sniffed === "zip" && claimed && ZIP_CONTAINERS.includes(claimed)) return claimed
  if (sniffed) return sniffed
  if (claimed && TEXT_FORMATS.includes(claimed) && looksLikeText(bytes)) return claimed
  return null
}

/** Read the start of a File and detect its format. */
export async function detectFileFormat(file: File): Promise<FileFormat | null> {
  const bytes = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer())
  return detectFormat(bytes, file.name)
}
