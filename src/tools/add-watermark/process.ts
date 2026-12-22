import { StandardFonts, degrees, rgb } from "pdf-lib"
import { loadPdf, savePdf } from "../pdf/load"
import { toPage, visualSize } from "../pdf/placement"
import { stemOf, type PdfInput, type PdfResult } from "../pdf/result"
import { unsupportedCharacter } from "../pdf/text"
import type { ToolLimits } from "../types"
import type { AddWatermarkOptions } from "./schema"

const COLORS = { gray: rgb(0.45, 0.45, 0.45), red: rgb(0.8, 0.1, 0.1), blue: rgb(0.1, 0.25, 0.75) }

/**
 * Stamp text across the middle of every page, as readers show it. This is not redaction:
 * the content underneath stays in the file and readable.
 */
export async function addWatermark(
  [input]: PdfInput[],
  options: AddWatermarkOptions,
  limits: ToolLimits,
): Promise<PdfResult> {
  if (!input) return { ok: false, error: "Add a PDF first." }
  const loaded = await loadPdf(input.bytes, input.name, limits.maxPages ?? 500)
  if (!loaded.ok) return loaded
  const doc = loaded.doc
  const font = await doc.embedFont(StandardFonts.HelveticaBold)
  const bad = unsupportedCharacter(font, options.text)
  if (bad) {
    return {
      ok: false,
      error: `“${bad}” can’t be used in a watermark yet. Use letters and symbols from Western European languages.`,
    }
  }

  for (const page of doc.getPages()) {
    const { width: vw, height: vh } = visualSize(page)
    const angle = options.angle === "diagonal" ? (Math.atan2(vh, vw) * 180) / Math.PI : 0
    // Shrink long text so it stays on the page.
    const room = (options.angle === "diagonal" ? Math.hypot(vw, vh) : vw) * 0.85
    const size = Math.min(
      options.fontSize,
      (options.fontSize * room) / font.widthOfTextAtSize(options.text, options.fontSize),
    )
    const width = font.widthOfTextAtSize(options.text, size)
    const capHeight = font.heightAtSize(size, { descender: false }) * 0.7
    // Start point so the text is centred, along its own direction.
    const a = (angle * Math.PI) / 180
    const vx = vw / 2 - (Math.cos(a) * width) / 2 + (Math.sin(a) * capHeight) / 2
    const vy = vh / 2 - (Math.sin(a) * width) / 2 - (Math.cos(a) * capHeight) / 2
    const at = toPage(page, vx, vy, angle)
    page.drawText(options.text, {
      x: at.x,
      y: at.y,
      size,
      font,
      color: COLORS[options.color],
      opacity: options.opacity,
      rotate: degrees(at.rotate),
    })
  }
  return {
    ok: true,
    files: [{ name: `${stemOf(input.name)}-watermarked.pdf`, bytes: await savePdf(doc) }],
  }
}
