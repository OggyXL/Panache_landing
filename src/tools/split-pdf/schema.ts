import { z } from "zod"

export const splitPdfOptions = z.object({
  mode: z.enum(["extract", "ranges", "every"]).default("extract"),
  pages: z.string().max(500).default(""),
  every: z.coerce.number().int().min(1).max(500).default(1),
})
export type SplitPdfOptions = z.infer<typeof splitPdfOptions>
