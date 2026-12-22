import { IMAGE_MIME, type RenderPlan } from "./plan"

export class UnsupportedEncodingError extends Error {}

/**
 * Draw a decoded image according to a plan and encode it. Browser-only (OffscreenCanvas).
 * Re-encoding drops all metadata (EXIF, GPS, camera details).
 */
export async function renderImage(source: ImageBitmap, plan: RenderPlan): Promise<Blob> {
  const { crop, rotate, flipH, flipV, width, height } = plan
  const turned = rotate === 90 || rotate === 270
  // Size of the drawn image before it is turned.
  const drawWidth = turned ? height : width
  const drawHeight = turned ? width : height

  // Shrink in halving steps: one big downscale on canvas looks jagged.
  let image: CanvasImageSource = source
  let sx = crop.x
  let sy = crop.y
  let sw = crop.width
  let sh = crop.height
  while (sw / 2 >= drawWidth && sh / 2 >= drawHeight) {
    const step = new OffscreenCanvas(Math.round(sw / 2), Math.round(sh / 2))
    const stepContext = step.getContext("2d")
    if (!stepContext) throw new Error("Canvas is not available")
    stepContext.imageSmoothingQuality = "high"
    stepContext.drawImage(image, sx, sy, sw, sh, 0, 0, step.width, step.height)
    image = step
    sx = 0
    sy = 0
    sw = step.width
    sh = step.height
  }

  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Canvas is not available")
  if (plan.background) {
    context.fillStyle = plan.background
    context.fillRect(0, 0, width, height)
  }
  context.imageSmoothingQuality = "high"
  context.translate(width / 2, height / 2)
  context.rotate((rotate * Math.PI) / 180)
  context.scale(flipH ? -1 : 1, flipV ? -1 : 1)
  context.drawImage(image, sx, sy, sw, sh, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight)

  const type = IMAGE_MIME[plan.format]
  const blob = await canvas.convertToBlob({
    type,
    quality: plan.format === "png" ? undefined : plan.quality,
  })
  // Browsers that can't encode a format quietly return PNG instead.
  if (blob.type !== type) throw new UnsupportedEncodingError(plan.format)
  return blob
}
