import type { Size } from "@/lib/images/dimensions"
import {
  backgroundFor,
  checkOutputPixels,
  fullCrop,
  resolveFormat,
  type ImageFormat,
  type PlanResult,
} from "../image/plan"
import type { ResizeImageOptions } from "./schema"

/** The output size for a resize, before any pixel-cap check. */
export function resizeTarget(options: ResizeImageOptions, source: Size): Size | null {
  const round = (n: number) => Math.max(1, Math.round(n))
  if (options.mode === "percent") {
    const scale = options.percent / 100
    return { width: round(source.width * scale), height: round(source.height * scale) }
  }
  const { width, height, keepAspect } = options
  if (!width && !height) return null
  if (!keepAspect) return { width: width || source.width, height: height || source.height }
  if (width && height) {
    // Fit inside the box without distorting.
    const scale = Math.min(width / source.width, height / source.height)
    return { width: round(source.width * scale), height: round(source.height * scale) }
  }
  const scale = width ? width / source.width : height / source.height
  return { width: round(source.width * scale), height: round(source.height * scale) }
}

export function planResize(
  options: ResizeImageOptions,
  source: Size,
  input: ImageFormat,
  maxPixels: number,
): PlanResult {
  const target = resizeTarget(options, source)
  if (!target) return { ok: false, error: "Enter a width, a height, or both." }
  const tooBig = checkOutputPixels(target, maxPixels)
  if (tooBig) return { ok: false, error: tooBig }
  const format = resolveFormat(options.format, input)
  return {
    ok: true,
    plan: {
      crop: fullCrop(source),
      rotate: 0,
      flipH: false,
      flipV: false,
      ...target,
      format,
      quality: options.quality,
      background: backgroundFor(format, options.background),
      suffix: `-${target.width}x${target.height}`,
    },
  }
}
