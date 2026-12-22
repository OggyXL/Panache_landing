import { convertDelimited } from "../data/delimited"
import type { TextResult } from "../data/result"
import type { CsvToTsvOptions } from "./schema"

export function csvToTsv(input: string, options: CsvToTsvOptions): TextResult {
  return convertDelimited(input, {
    from: options.delimiter,
    to: "\t",
    quoteAll: false,
    escapeFormulae: options.escapeFormulae,
  })
}
