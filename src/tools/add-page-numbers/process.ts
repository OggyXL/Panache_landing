import { StandardFonts, degrees, rgb } from "pdf-lib"
import { loadPdf, savePdf } from "../pdf/load"
import { toPage, visualSize } from "../pdf/placement"
import { stemOf, type PdfInput, type PdfResult } from "../pdf/result"
import type { ToolLimits } from "../types"
import type { AddPageNumbersOptions } from "./schema"

/** Distance from the page edge, in points (about 1 cm). */
export const MARGIN = 28

export function pageLabel(options: AddPageNumbersOptions, n: number, total: number): string {
  if (options.format === "page-n") return `Page ${n}`
  if (options.format === "n-of-total") return `${n} of ${total}`
  return String(n)
}

/** Number pages where readers show them, including pages with a /Rotate value. */
export async function addPageNumbers(
  [input]: PdfInput[],
  options: AddPageNumbersOptions,
  limits: ToolLimits,
): Promise<PdfResult> {
  if (!input) return { ok: false, error: "Add a PDF first." }
  const loaded = await loadPdf(input.bytes, input.name, limits.maxPages ?? 500)
  if (!loaded.ok) return loaded
  const doc = loaded.doc
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const pages = doc.getPages()
  const numbered = options.skipFirst ? pages.slice(1) : pages
  const total = options.start + numbered.length - 1
  const [vertical, horizontal] = options.position.split("-")

  numbered.forEach((page, i) => {
    const text = pageLabel(options, options.start + i, total)
    const width = font.widthOfTextAtSize(text, options.fontSize)
    const { width: vw, height: vh } = visualSize(page)
    const vx =
      horizontal === "left"
        ? MARGIN
        : horizontal === "right"
          ? vw - MARGIN - width
          : (vw - width) / 2
    const vy = vertical === "bottom" ? MARGIN : vh - MARGIN - options.fontSize
    const at = toPage(page, vx, vy)
    page.drawText(text, {
      x: at.x,
      y: at.y,
      size: options.fontSize,
      font,
      color: rgb(0.2, 0.2, 0.2),
      rotate: degrees(at.rotate),
    })
  })

  return {
    ok: true,
    files: [{ name: `${stemOf(input.name)}-numbered.pdf`, bytes: await savePdf(doc) }],
    note: `${numbered.length} ${numbered.length === 1 ? "page" : "pages"} numbered.`,
  }
}
