import { z } from "zod"

export const csvToXlsxOptions = z.object({
  delimiter: z.enum(["auto", ",", ";", "\t"]).default("auto"),
  numbers: z.boolean().default(true),
  header: z.boolean().default(true),
})
export type CsvToXlsxOptions = z.infer<typeof csvToXlsxOptions>
