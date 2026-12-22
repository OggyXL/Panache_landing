import { locate, type TextError } from "./result"

/**
 * Find the first JSON syntax error and where it is. JavaScript engines word JSON.parse
 * errors differently and often give no position, so this small scanner explains the
 * problem consistently. Only called after JSON.parse has already failed.
 */
export function findJsonError(text: string): TextError {
  let i = 0

  const fail = (message: string, at = i): never => {
    throw Object.assign(new Error(message), { offset: at })
  }
  const describe = (at: number) => {
    if (at >= text.length) return "the end of the input"
    const ch = text[at]
    if (ch === "\n" || ch === "\r") return "a line break"
    return `"${ch}"`
  }
  const ws = () => {
    while (i < text.length && " \t\n\r".includes(text[i])) i++
  }
  const expectChar = (ch: string, what: string) => {
    if (text[i] !== ch) fail(`Expected ${what} but found ${describe(i)}.`)
    i++
  }

  const string = () => {
    const start = i
    i++ // opening quote
    while (i < text.length) {
      const ch = text[i]
      if (ch === '"') return void i++
      if (ch === "\\") {
        const next = text[i + 1]
        if (next === "u") {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6)))
            fail("Invalid \\u escape: it needs four hex digits.", i)
          i += 6
        } else if (next !== undefined && '"\\/bfnrt'.includes(next)) i += 2
        else fail(`Invalid escape "\\${next ?? ""}" in a string.`, i)
        continue
      }
      if (ch < " ") fail("Strings can't contain raw line breaks or control characters.", i)
      i++
    }
    fail("This string is never closed.", start)
  }

  const number = () => {
    const match = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i))
    if (!match || match[0] === "-") fail(`Invalid number starting with ${describe(i)}.`)
    i += match![0].length
  }

  const value = (): void => {
    ws()
    const ch = text[i]
    if (ch === "{") return object()
    if (ch === "[") return array()
    if (ch === '"') return string()
    if (ch === "-" || (ch >= "0" && ch <= "9")) return number()
    for (const word of ["true", "false", "null"]) {
      if (text.startsWith(word, i)) return void (i += word.length)
    }
    if (ch === "'") fail("JSON strings need double quotes, not single quotes.")
    if (i >= text.length) fail("Expected a value but the input ended.")
    fail(`Unexpected ${describe(i)}: expected a value.`)
  }

  const object = () => {
    i++
    ws()
    if (text[i] === "}") return void i++
    for (;;) {
      ws()
      if (text[i] === "}") fail("Trailing comma: remove the comma before this }.")
      if (text[i] !== '"')
        fail(`Expected a property name in double quotes but found ${describe(i)}.`)
      string()
      ws()
      expectChar(":", 'a ":" after the property name')
      value()
      ws()
      if (text[i] === ",") {
        i++
        continue
      }
      if (text[i] === "}") return void i++
      fail(`Expected "," or "}" but found ${describe(i)}.`)
    }
  }

  const array = () => {
    i++
    ws()
    if (text[i] === "]") return void i++
    for (;;) {
      ws()
      if (text[i] === "]") fail("Trailing comma: remove the comma before this ].")
      value()
      ws()
      if (text[i] === ",") {
        i++
        continue
      }
      if (text[i] === "]") return void i++
      fail(`Expected "," or "]" but found ${describe(i)}.`)
    }
  }

  try {
    ws()
    if (i >= text.length) return { message: "The input is empty." }
    value()
    ws()
    if (i < text.length) fail(`Unexpected ${describe(i)} after the end of the JSON value.`)
    return { message: "The JSON is not valid." }
  } catch (error) {
    const offset = (error as { offset?: number }).offset ?? i
    return { message: (error as Error).message, ...locate(text, offset) }
  }
}

/** JSON.parse with a clear, positioned error instead of an exception. */
export function parseJson(
  text: string,
): { ok: true; value: unknown } | { ok: false; error: TextError } {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false, error: findJsonError(text) }
  }
}
