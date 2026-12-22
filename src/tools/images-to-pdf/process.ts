import { PDFDocument, degrees } from "pdf-lib"
import { sniffFormat } from "@/lib/files/detect"
import { jpegOrientation, orientationTurn } from "@/lib/images/exif"
import { readImageSize } from "@/lib/images/dimensions"
import { savePdf } from "../pdf/load"
import { stemOf, type PdfInput, type PdfResult } from "../pdf/result"
import type { ToolLimits } from "../types"
import type { ImagesToPdfOptions } from "./schema"

const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const
const MARGINS = { none: 0, small: 18, large: 36 } as const
/** Pixels to points at 96 dpi, for "fit to image" pages. */
const PX_TO_PT = 0.75

/** One image per page, scaled to fit inside the margins, photos turned upright. */
export async function imagesToPdf(
  inputs: PdfInput[],
  options: ImagesToPdfOptions,
  limits: ToolLimits,
): Promise<PdfResult> {
  if (inputs.length === 0) return { ok: false, error: "Add at least one image." }
  const doc = await PDFDocument.create()
  const margin = MARGINS[options.margin]

  for (const input of inputs) {
    const format = sniffFormat(input.bytes)
    if (format !== "jpeg" && format !== "png") {
      return { ok: false, error: `${input.name} isn’t a JPEG or PNG image.` }
    }
    const size = readImageSize(input.bytes, format)
    if (!size) return { ok: false, error: `${input.name} couldn’t be read. It may be damaged.` }
    if (limits.maxPixels && size.width * size.height > limits.maxPixels) {
      return {
        ok: false,
        error: `${input.name} is ${size.width} × ${size.height} pixels, more than the ${Math.round(limits.maxPixels / 1_000_000)} megapixel limit.`,
      }
    }

    let image
    try {
      image = format === "jpeg" ? await doc.embedJpg(input.bytes) : await doc.embedPng(input.bytes)
    } catch {
      return { ok: false, error: `${input.name} couldn’t be read. It may be damaged.` }
    }

    const turn = format === "jpeg" ? orientationTurn(jpegOrientation(input.bytes)) : 0
    const sideways = turn === 90 || turn === 270
    // Size of the image as it should appear.
    const shownW = sideways ? image.height : image.width
    const shownH = sideways ? image.width : image.height

    let pageW: number
    let pageH: number
    if (options.pageSize === "fit") {
      pageW = shownW * PX_TO_PT + margin * 2
      pageH = shownH * PX_TO_PT + margin * 2
    } else {
      const [short, long] = PAGE_SIZES[options.pageSize]
      const landscape =
        options.orientation === "landscape" || (options.orientation === "auto" && shownW > shownH)
      ;[pageW, pageH] = landscape ? [long, short] : [short, long]
    }

    const page = doc.addPage([pageW, pageH])
    const scale = Math.min((pageW - margin * 2) / shownW, (pageH - margin * 2) / shownH)
    const w = shownW * scale
    const h = shownH * scale
    const bx = (pageW - w) / 2
    const by = (pageH - h) / 2
    // drawImage turns anticlockwise around its corner, so place that corner accordingly.
    const drawW = sideways ? h : w
    const drawH = sideways ? w : h
    const placement =
      turn === 90
        ? { x: bx, y: by + h, rotate: degrees(-90) }
        : turn === 270
          ? { x: bx + w, y: by, rotate: degrees(90) }
          : turn === 180
            ? { x: bx + w, y: by + h, rotate: degrees(180) }
            : { x: bx, y: by, rotate: degrees(0) }
    page.drawImage(image, { ...placement, width: drawW, height: drawH })
  }

  const name = inputs.length === 1 ? `${stemOf(inputs[0].name)}.pdf` : "images.pdf"
  return {
    ok: true,
    files: [{ name, bytes: await savePdf(doc) }],
    note: `${inputs.length} ${inputs.length === 1 ? "page" : "pages"}.`,
  }
}
