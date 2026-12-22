import { PDFDocument, degrees } from "pdf-lib"
import { loadPdf, savePdf } from "../pdf/load"
import { stemOf, type PdfInput, type PdfResult } from "../pdf/result"
import type { ToolLimits } from "../types"
import type { OrganizePdfOptions } from "./schema"

/** Build a new PDF from the original pages in a new order, some turned, some left out. */
export async function organizePdf(
  [input]: PdfInput[],
  options: OrganizePdfOptions,
  limits: ToolLimits,
): Promise<PdfResult> {
  if (!input) return { ok: false, error: "Add a PDF first." }
  if (options.pages.length === 0) return { ok: false, error: "Keep at least one page." }
  const loaded = await loadPdf(input.bytes, input.name, limits.maxPages ?? 500)
  if (!loaded.ok) return loaded
  const count = loaded.doc.getPageCount()
  if (options.pages.some((p) => p.index >= count)) {
    return { ok: false, error: "The page list doesn’t match this PDF. Add the file again." }
  }

  const out = await PDFDocument.create()
  const copied = await out.copyPages(
    loaded.doc,
    options.pages.map((p) => p.index),
  )
  copied.forEach((page, i) => {
    const turn = options.pages[i].rotate
    if (turn) page.setRotation(degrees((page.getRotation().angle + turn) % 360))
    out.addPage(page)
  })
  return {
    ok: true,
    files: [{ name: `${stemOf(input.name)}-organized.pdf`, bytes: await savePdf(out) }],
    note: `${copied.length} of ${count} pages kept.`,
  }
}
