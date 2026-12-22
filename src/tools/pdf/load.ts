import { PDFDocument } from "pdf-lib"

export type LoadResult = { ok: true; doc: PDFDocument } | { ok: false; error: string }

/**
 * Open a PDF for editing. Password-protected files are refused (removing passwords is out of
 * scope), as are damaged files and files over the page limit.
 */
export async function loadPdf(
  bytes: Uint8Array,
  name: string,
  maxPages: number,
): Promise<LoadResult> {
  let doc: PDFDocument
  let pages: number
  try {
    // Load even if encrypted, then check: pdf-lib's own encryption error isn't reliably typed.
    doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true })
    // Damaged files can load and only fail once the page tree is read.
    pages = doc.getPageCount()
  } catch {
    return { ok: false, error: `${name} couldn't be opened. It may be damaged or not a real PDF.` }
  }
  if (doc.isEncrypted) {
    return {
      ok: false,
      error: `${name} is password-protected or encrypted, so it can't be changed here. Open it in a PDF reader, save an unprotected copy, and try again.`,
    }
  }
  if (pages === 0) return { ok: false, error: `${name} has no pages.` }
  if (pages > maxPages) {
    return { ok: false, error: `${name} has ${pages} pages. This tool handles up to ${maxPages}.` }
  }
  return { ok: true, doc }
}

/** Save with object streams, which keeps files compact. */
export async function savePdf(doc: PDFDocument): Promise<Uint8Array> {
  return doc.save({ useObjectStreams: true })
}
