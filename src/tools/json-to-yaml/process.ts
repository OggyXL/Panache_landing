import { stringify } from "yaml"
import { parseJson } from "../data/json-errors"
import { sortKeysDeep } from "../data/json-shared"
import type { TextResult } from "../data/result"
import { stripBom } from "../data/text"
import type { JsonToYamlOptions } from "./schema"

/** Convert JSON to YAML. Strings any YAML reader could misread (yes, on, 1.0, null…) are quoted. */
export function jsonToYaml(input: string, options: JsonToYamlOptions): TextResult {
  const parsed = parseJson(stripBom(input))
  if (!parsed.ok) return parsed
  const value = options.sortKeys ? sortKeysDeep(parsed.value) : parsed.value
  const output = stringify(value, {
    indent: Number(options.indent),
    // Quote by YAML 1.1 rules too, so older readers (PyYAML, many config tools) don't turn
    // strings like "yes", "on" or "0777" into booleans or numbers. Still valid YAML 1.2.
    version: "1.1",
    // JSON has no anchors: never invent aliases for repeated objects.
    aliasDuplicateObjects: false,
    lineWidth: 0,
  })
  return { ok: true, output }
}
