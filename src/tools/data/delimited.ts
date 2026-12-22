import Papa from "papaparse"
import type { TextResult } from "./result"
import { stripBom } from "./text"

export type DelimitedOptions = {
  /** Input separator; "auto" detects comma or semicolon for CSV. */
  from: "," | ";" | "\t" | "auto"
  to: "," | ";" | "\t"
  quoteAll: boolean
  /** Prefix cells starting with = + - @ with ' so spreadsheets show them as text. */
  escapeFormulae: boolean
}

/**
 * Convert between CSV and TSV. Cells are copied as text: nothing is calculated, and
 * formulas are never run. Fields containing the separator, quotes or line breaks are quoted.
 */
export function convertDelimited(input: string, options: DelimitedOptions): TextResult {
  const text = stripBom(input)
  if (text.trim() === "") return { ok: false, error: { message: "The input is empty." } }

  const parsed = Papa.parse<string[]>(text, {
    delimiter: options.from === "auto" ? "" : options.from,
    delimitersToGuess: [",", ";", "\t", "|"],
    skipEmptyLines: false,
    dynamicTyping: false,
  })
  // A trailing newline produces one empty row; drop it so output matches input.
  const rows = parsed.data
  if (rows.length > 0 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "")
    rows.pop()

  const fatal = parsed.errors.find((e) => e.type === "Quotes")
  if (fatal) {
    return {
      ok: false,
      error: {
        message: `${fatal.message}. Check that every quoted field has a closing quote.`,
        ...(fatal.row !== undefined ? { line: fatal.row + 1, column: 1 } : {}),
      },
    }
  }

  const widths = new Set(rows.map((r) => r.length))
  const output = Papa.unparse(rows, {
    delimiter: options.to,
    quotes: options.quoteAll,
    escapeFormulae: options.escapeFormulae,
    newline: "\r\n",
  })
  const note =
    widths.size > 1
      ? `${rows.length} rows converted. Rows have different numbers of columns; they were kept as they are.`
      : `${rows.length} ${rows.length === 1 ? "row" : "rows"} converted.`
  return { ok: true, output, note }
}
