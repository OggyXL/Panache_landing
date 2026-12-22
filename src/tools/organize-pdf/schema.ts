import { z } from "zod"

export const organizePdfOptions = z.object({
  /** The new document, page by page: which original page (0-based) and how far to turn it. */
  pages: z
    .array(
      z.object({
        index: z.number().int().min(0),
        rotate: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
      }),
    )
    .default([]),
})
export type OrganizePdfOptions = z.infer<typeof organizePdfOptions>
