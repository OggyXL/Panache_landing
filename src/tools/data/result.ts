/** Outcome of a text tool. Processing functions never throw; they return an error instead. */
export type TextResult =
  { ok: true; output: string; note?: string } | { ok: false; error: TextError }

export type TextError = {
  message: string
  /** 1-based position of the problem in the input, when known. */
  line?: number
  column?: number
}

/** 1-based line and column for a 0-based offset into text. */
export function locate(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, Math.max(0, Math.min(offset, text.length)))
  const lines = before.split(/\r\n|\r|\n/)
  return { line: lines.length, column: lines[lines.length - 1].length + 1 }
}

export function describeError(error: TextError): string {
  return error.line ? `Line ${error.line}, column ${error.column}: ${error.message}` : error.message
}
