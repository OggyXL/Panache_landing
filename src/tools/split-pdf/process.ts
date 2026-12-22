import { PDFDocument } from "pdf-lib"
import { loadPdf, savePdf } from "../pdf/load"
import { parsePageRanges, rangeIndexes, type PageRange } from "../pdf/ranges"
import { stemOf, type PdfInput, type PdfResult } from "../pdf/result"
import type { ToolLimits } from "../types"
import type { SplitPdfOptions } from "./schema"

const label = ({ from, to }: PageRange) => (from === to ? `page-${from}` : `pages-${from}-${to}`)

/**
 * extract: one PDF with the chosen pages. ranges: one PDF per range. every: a new PDF every
 * N pages.
 */
export async function splitPdf(
  [input]: PdfInput[],
  options: SplitPdfOptions,
  limits: ToolLimits,
): Promise<PdfResult> {
  if (!input) return { ok: false, error: "Add a PDF first." }
  const loaded = await loadPdf(input.bytes, input.name, limits.maxPages ?? 500)
  if (!loaded.ok) return loaded
  const source = loaded.doc
  const count = source.getPageCount()
  const stem = stemOf(input.name)

  let groups: PageRange[][]
  if (options.mode === "every") {
    groups = []
    for (let from = 1; from <= count; from += options.every) {
      groups.push([{ from, to: Math.min(count, from + options.every - 1) }])
    }
  } else {
    const parsed = parsePageRanges(options.pages, count)
    if (!parsed.ok) return parsed
    groups = options.mode === "extract" ? [parsed.ranges] : parsed.ranges.map((r) => [r])
  }

  const files = []
  for (const ranges of groups) {
    const out = await PDFDocument.create()
    const pages = await out.copyPages(source, rangeIndexes(ranges))
    pages.forEach((page) => out.addPage(page))
    const name =
      options.mode === "extract" && ranges.length > 1
        ? `${stem}-extracted.pdf`
        : `${stem}-${label(ranges[0])}.pdf`
    files.push({ name, bytes: await savePdf(out) })
  }
  return {
    ok: true,
    files,
    note: files.length === 1 ? undefined : `${files.length} PDFs created.`,
  }
}
