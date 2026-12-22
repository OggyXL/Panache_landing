import { z } from "zod"

export const jsonToYamlOptions = z.object({
  indent: z.enum(["2", "4"]).default("2"),
  sortKeys: z.boolean().default(false),
})
export type JsonToYamlOptions = z.infer<typeof jsonToYamlOptions>
