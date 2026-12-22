import { z } from "zod"

export const tsvToCsvOptions = z.object({
  delimiter: z.enum([",", ";"]).default(","),
  quoteAll: z.boolean().default(false),
  escapeFormulae: z.boolean().default(false),
})
export type TsvToCsvOptions = z.infer<typeof tsvToCsvOptions>
