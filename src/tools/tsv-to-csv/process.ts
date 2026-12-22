import { convertDelimited } from "../data/delimited"
import type { TextResult } from "../data/result"
import type { TsvToCsvOptions } from "./schema"

export function tsvToCsv(input: string, options: TsvToCsvOptions): TextResult {
  return convertDelimited(input, {
    from: "\t",
    to: options.delimiter,
    quoteAll: options.quoteAll,
    escapeFormulae: options.escapeFormulae,
  })
}
