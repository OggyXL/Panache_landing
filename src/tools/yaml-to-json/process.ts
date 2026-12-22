import { parseAllDocuments } from "yaml"
import type { TextResult } from "../data/result"
import { stripBom } from "../data/text"
import type { YamlToJsonOptions } from "./schema"

/** Most aliases one document may expand. Stops "billion laughs" alias bombs. */
export const MAX_ALIAS_COUNT = 100

/**
 * Convert YAML to JSON safely: core schema only (no custom types or dates), custom tags
 * rejected rather than guessed, aliases limited, and one document per file.
 */
export function yamlToJson(input: string, options: YamlToJsonOptions): TextResult {
  const docs = parseAllDocuments(stripBom(input), {
    schema: "core",
    uniqueKeys: true,
    prettyErrors: true,
    merge: false,
  })
  if (!Array.isArray(docs)) return { ok: false, error: { message: "The input is empty." } }
  if (docs.length === 0) return { ok: false, error: { message: "The input is empty." } }
  if (docs.length > 1) {
    return {
      ok: false,
      error: {
        message: `This file has ${docs.length} YAML documents (separated by ---). Convert them one at a time.`,
      },
    }
  }

  const doc = docs[0]
  const problem = doc.errors[0] ?? doc.warnings.find((w) => w.code === "TAG_RESOLVE_FAILED")
  if (problem) {
    const message = problem.message.split("\n")[0].replace(/ at line \d+, column \d+:?$/, "")
    const line = problem.linePos?.[0]
    return {
      ok: false,
      error: {
        message:
          problem.code === "TAG_RESOLVE_FAILED"
            ? `${message}. Custom YAML tags aren't supported, so the file wasn't converted.`
            : `${message}.`,
        ...(line ? { line: line.line, column: line.col } : {}),
      },
    }
  }

  let value: unknown
  try {
    value = doc.toJS({ maxAliasCount: MAX_ALIAS_COUNT })
  } catch (error) {
    const message = (error as Error).message
    return {
      ok: false,
      error: {
        message: /alias/i.test(message)
          ? "This YAML expands too many aliases (*references), which can be used to overload converters. It wasn't converted."
          : message,
      },
    }
  }

  const output =
    options.style === "minify"
      ? JSON.stringify(value ?? null)
      : JSON.stringify(value ?? null, null, Number(options.style))
  return { ok: true, output }
}
