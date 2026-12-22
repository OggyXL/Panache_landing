import Papa from "papaparse"
import { stripBom } from "../data/text"
import { buildXlsx } from "../data/xlsx"
import type { CsvToXlsxOptions } from "./schema"

export type BinaryResult =
  | { ok: true; bytes: Uint8Array; note: string }
  | { ok: false; error: { message: string; line?: number; column?: number } }

/** CSV text to an XLSX workbook. Never throws; nothing is calculated or run. */
export function csvToXlsx(input: string, options: CsvToXlsxOptions, sheet?: string): BinaryResult {
  const text = stripBom(input)
  if (text.trim() === "") return { ok: false, error: { message: "The file is empty." } }
  const parsed = Papa.parse<string[]>(text, {
    delimiter: options.delimiter === "auto" ? "" : options.delimiter,
    delimitersToGuess: [",", ";", "\t", "|"],
    skipEmptyLines: false,
    dynamicTyping: false,
  })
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
  try {
    const bytes = buildXlsx(rows, {
      numbers: options.numbers,
      header: options.header,
      sheetName: sheet,
    })
    return {
      ok: true,
      bytes,
      note: `${rows.length.toLocaleString("en")} ${rows.length === 1 ? "row" : "rows"} converted.`,
    }
  } catch (error) {
    return {
      ok: false,
      error: {
        message: error instanceof RangeError ? error.message : "The workbook couldn't be built.",
      },
    }
  }
}
