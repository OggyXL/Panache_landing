import type { Size } from "@/lib/images/dimensions"
import {
  backgroundFor,
  resolveFormat,
  rotatedSize,
  type ImageFormat,
  type PlanResult,
  type RenderPlan,
} from "../image/plan"
import type { CropRotateImageOptions } from "./schema"

/** Keep the crop box inside the image; an unset box means the whole image. */
export function clampCrop(options: CropRotateImageOptions, source: Size): RenderPlan["crop"] {
  if (!options.cropWidth || !options.cropHeight) {
    return { x: 0, y: 0, width: source.width, height: source.height }
  }
  const x = Math.min(options.cropX, source.width - 1)
  const y = Math.min(options.cropY, source.height - 1)
  return {
    x,
    y,
    width: Math.max(1, Math.min(options.cropWidth, source.width - x)),
    height: Math.max(1, Math.min(options.cropHeight, source.height - y)),
  }
}

export function planCropRotate(
  options: CropRotateImageOptions,
  source: Size,
  input: ImageFormat,
): PlanResult {
  const crop = clampCrop(options, source)
  const rotate = Number(options.rotate) as RenderPlan["rotate"]
  const format = resolveFormat(options.format, input)
  return {
    ok: true,
    plan: {
      crop,
      rotate,
      flipH: options.flipH,
      flipV: options.flipV,
      ...rotatedSize(crop, rotate),
      format,
      quality: options.quality,
      background: backgroundFor(format, options.background),
      suffix: "-edited",
    },
  }
}
