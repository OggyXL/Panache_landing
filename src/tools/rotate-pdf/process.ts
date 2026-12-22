import { degrees } from "pdf-lib"
import { loadPdf, savePdf } from "../pdf/load"
import { parsePageRanges, rangeIndexes } from "../pdf/ranges"
import { stemOf, type PdfInput, type PdfResult } from "../pdf/result"
import type { ToolLimits } from "../types"
import type { RotatePdfOptions } from "./schema"

/** Turn all pages, or chosen ones, clockwise. Page content is not re-rendered. */
export async function rotatePdf(
  [input]: PdfInput[],
  options: RotatePdfOptions,
  limits: ToolLimits,
): Promise<PdfResult> {
  if (!input) return { ok: false, error: "Add a PDF first." }
  const loaded = await loadPdf(input.bytes, input.name, limits.maxPages ?? 500)
  if (!loaded.ok) return loaded
  const doc = loaded.doc
  let indexes = doc.getPageIndices()
  if (options.which === "pages") {
    const parsed = parsePageRanges(options.pages, doc.getPageCount())
    if (!parsed.ok) return parsed
    indexes = [...new Set(rangeIndexes(parsed.ranges))]
  }
  const turn = Number(options.angle)
  for (const i of indexes) {
    const page = doc.getPage(i)
    page.setRotation(degrees((page.getRotation().angle + turn) % 360))
  }
  return {
    ok: true,
    files: [{ name: `${stemOf(input.name)}-rotated.pdf`, bytes: await savePdf(doc) }],
    note: `${indexes.length} ${indexes.length === 1 ? "page" : "pages"} turned.`,
  }
}
