import { z } from "zod"
import { background, outputChoice, pixels, quality } from "../image/options"

export const cropRotateImageOptions = z.object({
  /** Crop box in pixels of the upright image; width/height 0 means the whole image. */
  cropX: pixels,
  cropY: pixels,
  cropWidth: pixels,
  cropHeight: pixels,
  rotate: z.enum(["0", "90", "180", "270"]).default("0"),
  flipH: z.boolean().default(false),
  flipV: z.boolean().default(false),
  format: outputChoice,
  quality,
  background,
})
export type CropRotateImageOptions = z.infer<typeof cropRotateImageOptions>
