import { inflateSync } from "fflate"
import { AppError } from "@filemora/shared"

/**
 * Checks on an office file before LibreOffice sees it. DOCX/XLSX/PPTX and ODT/ODS/ODP are ZIP
 * packages: we read the ZIP's central directory (no decompression) to refuse
 * decompression bombs, encrypted packages and files whose contents don't match their type.
 */

export type OfficeFormat = "docx" | "xlsx" | "pptx" | "odt" | "ods" | "odp"

export const PACKAGE_LIMITS = {
  entries: 10_000,
  /** Sum of uncompressed sizes. */
  expandedBytes: 1024 ** 3,
  /** Uncompressed / compressed, for entries big enough to matter. */
  ratio: 250,
  ratioMinBytes: 4 * 1024 ** 2,
}

const OOXML_PARTS: Partial<Record<OfficeFormat, string>> = {
  docx: "word/document.xml",
  xlsx: "xl/workbook.xml",
  pptx: "ppt/presentation.xml",
}

const ODF_MIMETYPES: Partial<Record<OfficeFormat, string>> = {
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
}

const LABEL: Record<OfficeFormat, string> = {
  docx: "Word document",
  xlsx: "Excel workbook",
  pptx: "PowerPoint presentation",
  odt: "OpenDocument text file",
  ods: "OpenDocument spreadsheet",
  odp: "OpenDocument presentation",
}

type Entry = {
  name: string
  method: number
  flags: number
  compressedSize: number
  size: number
  localOffset: number
}

function invalid(format: OfficeFormat) {
  return new AppError(
    "INVALID_FILE",
    `This file isn't a valid ${LABEL[format]}. It may be damaged.`,
  )
}

/** The ZIP central directory, without decompressing anything. */
export function readEntries(bytes: Uint8Array, format: OfficeFormat): Entry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // End of central directory: 22 bytes plus a comment of up to 64 KiB, at the very end.
  let eocd = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw invalid(format)
  const count = view.getUint16(eocd + 10, true)
  const cdSize = view.getUint32(eocd + 12, true)
  const cdOffset = view.getUint32(eocd + 16, true)
  // ZIP64 markers: no real office document needs them; refuse rather than half-parse.
  if (count === 0xffff || cdOffset === 0xffffffff) throw invalid(format)
  if (count > PACKAGE_LIMITS.entries)
    throw new AppError("LIMIT_EXCEEDED", "This file has too many parts to process safely.")
  if (cdOffset + cdSize > eocd) throw invalid(format)

  const entries: Entry[] = []
  let p = cdOffset
  const decoder = new TextDecoder()
  for (let i = 0; i < count; i++) {
    if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) throw invalid(format)
    const nameLength = view.getUint16(p + 28, true)
    const extraLength = view.getUint16(p + 30, true)
    const commentLength = view.getUint16(p + 32, true)
    entries.push({
      flags: view.getUint16(p + 8, true),
      method: view.getUint16(p + 10, true),
      compressedSize: view.getUint32(p + 20, true),
      size: view.getUint32(p + 24, true),
      localOffset: view.getUint32(p + 42, true),
      name: decoder.decode(bytes.subarray(p + 46, p + 46 + nameLength)),
    })
    p += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

/** One entry's bytes (only used for small parts: the ODF mimetype and manifest). */
function entryData(bytes: Uint8Array, entry: Entry, format: OfficeFormat): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const p = entry.localOffset
  if (p + 30 > bytes.length || view.getUint32(p, true) !== 0x04034b50) throw invalid(format)
  const start = p + 30 + view.getUint16(p + 26, true) + view.getUint16(p + 28, true)
  const data = bytes.subarray(start, start + entry.compressedSize)
  if (entry.method === 0) return data
  if (entry.method === 8 && entry.size <= 4 * 1024 ** 2) {
    try {
      return inflateSync(data, { out: new Uint8Array(entry.size) })
    } catch {
      throw invalid(format)
    }
  }
  throw invalid(format)
}

/**
 * Throws AppError unless `bytes` is a plausible, unencrypted office package of `format` that
 * stays within the expansion limits.
 */
export function checkOfficePackage(bytes: Uint8Array, format: OfficeFormat) {
  const entries = readEntries(bytes, format)
  let expanded = 0
  for (const entry of entries) {
    if (entry.flags & 0x1) throw new AppError("ENCRYPTED_FILE")
    expanded += entry.size
    if (
      entry.size > PACKAGE_LIMITS.ratioMinBytes &&
      entry.size / Math.max(1, entry.compressedSize) > PACKAGE_LIMITS.ratio
    ) {
      throw new AppError("LIMIT_EXCEEDED", "This file expands to far more data than it holds.")
    }
  }
  if (expanded > PACKAGE_LIMITS.expandedBytes)
    throw new AppError("LIMIT_EXCEEDED", "This file expands to more data than we can process.")

  const names = new Set(entries.map((e) => e.name))
  const ooxml = OOXML_PARTS[format]
  if (ooxml) {
    if (!names.has("[Content_Types].xml") || !names.has(ooxml)) throw invalid(format)
    return
  }
  // ODF: the first entry is an uncompressed "mimetype" naming the exact document type.
  const first = entries[0]
  if (!first || first.name !== "mimetype") throw invalid(format)
  const mimetype = new TextDecoder().decode(entryData(bytes, first, format)).trim()
  if (mimetype !== ODF_MIMETYPES[format]) throw invalid(format)
  const manifest = entries.find((e) => e.name === "META-INF/manifest.xml")
  if (!manifest) throw invalid(format)
  const xml = new TextDecoder().decode(entryData(bytes, manifest, format))
  if (xml.includes("encryption-data")) throw new AppError("ENCRYPTED_FILE")
}
