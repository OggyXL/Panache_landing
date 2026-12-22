import { z } from "zod"

export const imagesToPdfOptions = z.object({
  pageSize: z.enum(["fit", "a4", "letter"]).default("a4"),
  orientation: z.enum(["auto", "portrait", "landscape"]).default("auto"),
  margin: z.enum(["none", "small", "large"]).default("small"),
})
export type ImagesToPdfOptions = z.infer<typeof imagesToPdfOptions>
