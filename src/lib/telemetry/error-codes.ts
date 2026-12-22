/** Coarse error codes for analytics. Messages themselves never leave the browser. */
export type ErrorCode =
  | "too_large"
  | "too_many_files"
  | "wrong_format"
  | "empty"
  | "encrypted"
  | "damaged"
  | "invalid_input"
  | "unsupported_browser"
  | "crashed"
  | "other"

const RULES: [RegExp, ErrorCode][] = [
  [/password-protected|encrypted/i, "encrypted"],
  [
    /megapixel|accepts files up to|accepts up to|too large|more than .* pages|handles up to/i,
    "too_large",
  ],
  [/one file at a time|files at once|at least two/i, "too_many_files"],
  [/is empty|input is empty|paste some text/i, "empty"],
  [/this browser can't|this browser can’t/i, "unsupported_browser"],
  [/stopped unexpectedly/i, "crashed"],
  [/damaged|couldn't be (opened|read)|couldn’t be (opened|read)|not a real pdf/i, "damaged"],
  [/accepts|isn't a|isn’t a|doesn't look like|format/i, "wrong_format"],
  [
    /line \d+|expected|invalid|custom yaml tags|aliases|doesn’t exist|goes backwards|enter /i,
    "invalid_input",
  ],
]

export function classifyError(message: string): ErrorCode {
  return RULES.find(([pattern]) => pattern.test(message))?.[1] ?? "other"
}
