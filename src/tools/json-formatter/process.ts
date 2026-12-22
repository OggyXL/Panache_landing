import { indentFor, sortKeysDeep } from "../data/json-shared"
import { parseJson } from "../data/json-errors"
import type { TextResult } from "../data/result"
import { stripBom } from "../data/text"
import type { JsonFormatterOptions } from "./schema"

/** Validate JSON and pretty-print or minify it. */
export function formatJson(input: string, options: JsonFormatterOptions): TextResult {
  const parsed = parseJson(stripBom(input))
  if (!parsed.ok) return parsed
  const value = options.sortKeys ? sortKeysDeep(parsed.value) : parsed.value
  const output =
    options.style === "minify"
      ? JSON.stringify(value)
      : JSON.stringify(value, null, indentFor(options.style))
  return { ok: true, output, note: "Valid JSON." }
}
