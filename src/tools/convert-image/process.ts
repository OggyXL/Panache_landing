import type { Size } from "@/lib/images/dimensions"
import { backgroundFor, fullCrop, type PlanResult } from "../image/plan"
import type { ConvertImageOptions } from "./schema"

/** Same pixels, new format. */
export function planConvert(options: ConvertImageOptions, source: Size): PlanResult {
  return {
    ok: true,
    plan: {
      crop: fullCrop(source),
      rotate: 0,
      flipH: false,
      flipV: false,
      width: source.width,
      height: source.height,
      format: options.format,
      quality: options.quality,
      background: backgroundFor(options.format, options.background),
      suffix: "",
    },
  }
}
