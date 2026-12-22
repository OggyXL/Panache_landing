import type { PDFPage } from "pdf-lib"

/**
 * Pages can carry a /Rotate value, so what readers show differs from the page's own
 * coordinates. These helpers work in "visual" coordinates (as the page is shown: origin at
 * the bottom-left, y up) and convert to the page's coordinates for drawing.
 */

export type Placement = { x: number; y: number; rotate: number }

function pageRotation(page: PDFPage): 0 | 90 | 180 | 270 {
  const angle = ((page.getRotation().angle % 360) + 360) % 360
  return ((Math.round(angle / 90) * 90) % 360) as 0 | 90 | 180 | 270
}

/** The visible area (crop box) as the reader shows it. */
export function visualSize(page: PDFPage): { width: number; height: number } {
  const box = page.getCropBox()
  const turned = pageRotation(page) % 180 !== 0
  return turned
    ? { width: box.height, height: box.width }
    : { width: box.width, height: box.height }
}

/**
 * Convert a visual point and a visual text angle (degrees, anticlockwise) to page
 * coordinates and the angle to draw with.
 */
export function toPage(page: PDFPage, vx: number, vy: number, visualAngle = 0): Placement {
  const box = page.getCropBox()
  const r = pageRotation(page)
  const { width: w, height: h } = box
  let x: number
  let y: number
  if (r === 0) [x, y] = [vx, vy]
  else if (r === 90) [x, y] = [w - vy, vx]
  else if (r === 180) [x, y] = [w - vx, h - vy]
  else [x, y] = [vy, h - vx]
  return { x: box.x + x, y: box.y + y, rotate: (visualAngle + r) % 360 }
}
