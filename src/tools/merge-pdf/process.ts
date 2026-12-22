import { PDFDocument } from "pdf-lib"
import { loadPdf, savePdf } from "../pdf/load"
import type { PdfInput, PdfResult } from "../pdf/result"
import type { ToolLimits } from "../types"
import type { MergePdfOptions } from "./schema"

/** Join PDFs in the order given. */
export async function mergePdf(
  inputs: PdfInput[],
  _options: MergePdfOptions,
  limits: ToolLimits,
): Promise<PdfResult> {
  if (inputs.length < 2) return { ok: false, error: "Add at least two PDFs to merge." }
  const maxPages = limits.maxPages ?? 500
  const merged = await PDFDocument.create()
  for (const input of inputs) {
    const loaded = await loadPdf(input.bytes, input.name, maxPages)
    if (!loaded.ok) return loaded
    if (merged.getPageCount() + loaded.doc.getPageCount() > maxPages) {
      return {
        ok: false,
        error: `Together these PDFs have more than ${maxPages} pages, the limit for one merge.`,
      }
    }
    const pages = await merged.copyPages(loaded.doc, loaded.doc.getPageIndices())
    pages.forEach((page) => merged.addPage(page))
  }
  return {
    ok: true,
    files: [{ name: "merged.pdf", bytes: await savePdf(merged) }],
    note: `${inputs.length} files, ${merged.getPageCount()} pages.`,
  }
}
