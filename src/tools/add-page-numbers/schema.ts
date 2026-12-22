import { z } from "zod"

export const addPageNumbersOptions = z.object({
  position: z
    .enum(["bottom-center", "bottom-right", "bottom-left", "top-center", "top-right", "top-left"])
    .default("bottom-center"),
  format: z.enum(["n", "page-n", "n-of-total"]).default("n"),
  start: z.coerce.number().int().min(0).max(100_000).default(1),
  fontSize: z.coerce.number().min(6).max(48).default(11),
  skipFirst: z.boolean().default(false),
})
export type AddPageNumbersOptions = z.infer<typeof addPageNumbersOptions>
