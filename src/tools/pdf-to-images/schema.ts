import { z } from "zod"

export const pdfToImagesOptions = z.object({
  format: z.enum(["png", "jpeg"]).default("png"),
  dpi: z.enum(["72", "150", "300"]).default("150"),
  which: z.enum(["all", "pages"]).default("all"),
  pages: z.string().max(500).default(""),
})
export type PdfToImagesOptions = z.infer<typeof pdfToImagesOptions>

/** Largest image one page may become, in pixels. */
export const MAX_PAGE_PIXELS = 40_000_000
