import { z } from "zod"
import { pixels } from "../image/options"

export const compressImageOptions = z.object({
  quality: z.coerce.number().min(0.1).max(0.95).default(0.75),
  format: z.enum(["same", "jpeg", "webp"]).default("same"),
  /** Shrink so the longest side is at most this many pixels; 0 keeps the size. */
  maxSide: pixels,
})
export type CompressImageOptions = z.infer<typeof compressImageOptions>
