import { z } from "zod"
import { background, outputChoice, pixels, quality } from "../image/options"

export const resizeImageOptions = z.object({
  mode: z.enum(["pixels", "percent"]).default("pixels"),
  width: pixels,
  height: pixels,
  keepAspect: z.boolean().default(true),
  percent: z.coerce.number().min(1).max(1000).default(50),
  format: outputChoice,
  quality,
  background,
})
export type ResizeImageOptions = z.infer<typeof resizeImageOptions>
