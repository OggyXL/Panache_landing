import { z } from "zod"

export const rotatePdfOptions = z.object({
  angle: z.enum(["90", "180", "270"]).default("90"),
  which: z.enum(["all", "pages"]).default("all"),
  pages: z.string().max(500).default(""),
})
export type RotatePdfOptions = z.infer<typeof rotatePdfOptions>
