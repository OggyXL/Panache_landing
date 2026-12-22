import type { Size } from "@/lib/images/dimensions"
import {
  backgroundFor,
  fullCrop,
  resolveFormat,
  type ImageFormat,
  type PlanResult,
} from "../image/plan"
import type { CompressImageOptions } from "./schema"

export function planCompress(
  options: CompressImageOptions,
  source: Size,
  input: ImageFormat,
): PlanResult {
  const longest = Math.max(source.width, source.height)
  // Only ever shrink.
  const scale = options.maxSide && options.maxSide < longest ? options.maxSide / longest : 1
  const format = resolveFormat(options.format, input)
  return {
    ok: true,
    plan: {
      crop: fullCrop(source),
      rotate: 0,
      flipH: false,
      flipV: false,
      width: Math.max(1, Math.round(source.width * scale)),
      height: Math.max(1, Math.round(source.height * scale)),
      format,
      quality: options.quality,
      background: backgroundFor(format, "#ffffff"),
      suffix: "-compressed",
    },
  }
}
