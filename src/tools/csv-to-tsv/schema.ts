import { z } from "zod"

export const csvToTsvOptions = z.object({
  delimiter: z.enum(["auto", ",", ";"]).default("auto"),
  escapeFormulae: z.boolean().default(false),
})
export type CsvToTsvOptions = z.infer<typeof csvToTsvOptions>
