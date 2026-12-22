import { z } from "zod"

export const jsonFormatterOptions = z.object({
  style: z.enum(["2", "4", "tab", "minify"]).default("2"),
  sortKeys: z.boolean().default(false),
})
export type JsonFormatterOptions = z.infer<typeof jsonFormatterOptions>
