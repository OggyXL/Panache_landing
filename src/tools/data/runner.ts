import type { z } from "zod"
import { csvToTsv } from "../csv-to-tsv/process"
import { csvToTsvOptions } from "../csv-to-tsv/schema"
import { formatJson } from "../json-formatter/process"
import { jsonFormatterOptions } from "../json-formatter/schema"
import { jsonToYaml } from "../json-to-yaml/process"
import { jsonToYamlOptions } from "../json-to-yaml/schema"
import { tsvToCsv } from "../tsv-to-csv/process"
import { tsvToCsvOptions } from "../tsv-to-csv/schema"
import { yamlToJson } from "../yaml-to-json/process"
import { yamlToJsonOptions } from "../yaml-to-json/schema"
import type { TextResult } from "./result"

type TextTool<S extends z.ZodType> = {
  schema: S
  process: (input: string, options: z.infer<S>) => TextResult
}

function textTool<S extends z.ZodType>(tool: TextTool<S>): TextTool<z.ZodType> {
  return tool as unknown as TextTool<z.ZodType>
}

/** Every text tool the data worker can run, by registry id. */
export const TEXT_TOOLS: Record<string, TextTool<z.ZodType>> = {
  "json-formatter": textTool({ schema: jsonFormatterOptions, process: formatJson }),
  "json-to-yaml": textTool({ schema: jsonToYamlOptions, process: jsonToYaml }),
  "yaml-to-json": textTool({ schema: yamlToJsonOptions, process: yamlToJson }),
  "csv-to-tsv": textTool({ schema: csvToTsvOptions, process: csvToTsv }),
  "tsv-to-csv": textTool({ schema: tsvToCsvOptions, process: tsvToCsv }),
}

/** Validate options, then run. Never throws. */
export function runTextTool(toolId: string, input: string, options: unknown): TextResult {
  const tool = TEXT_TOOLS[toolId]
  if (!tool) return { ok: false, error: { message: `Unknown tool: ${toolId}` } }
  const parsed = tool.schema.safeParse(options ?? {})
  if (!parsed.success) return { ok: false, error: { message: "Those options aren't valid." } }
  try {
    return tool.process(input, parsed.data)
  } catch (error) {
    return { ok: false, error: { message: `Something went wrong: ${(error as Error).message}` } }
  }
}
