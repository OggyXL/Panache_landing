import { z } from "zod"

export const yamlToJsonOptions = z.object({
  style: z.enum(["2", "4", "minify"]).default("2"),
})
export type YamlToJsonOptions = z.infer<typeof yamlToJsonOptions>
