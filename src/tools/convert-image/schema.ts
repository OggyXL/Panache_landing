import { z } from "zod"
import { background, imageFormat, quality } from "../image/options"

export const convertImageOptions = z.object({
  format: imageFormat.default("jpeg"),
  quality,
  background,
})
export type ConvertImageOptions = z.infer<typeof convertImageOptions>
