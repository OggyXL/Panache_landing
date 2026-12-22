/**
 * Structured JSON logs. Log IDs, tool, durations, sizes and error codes, never file names,
 * file contents, signed URLs or secrets (docs/file-platform/03-architecture.md).
 */
type Fields = Record<string, string | number | boolean | undefined | null>

function write(level: "info" | "warn" | "error", message: string, fields: Fields = {}) {
  const line = JSON.stringify({ level, message, ...fields, at: new Date().toISOString() })
  if (level === "error") console.error(line)
  else if (process.env.APP_ENV !== "test") console.log(line)
}

export const log = {
  info: (message: string, fields?: Fields) => write("info", message, fields),
  warn: (message: string, fields?: Fields) => write("warn", message, fields),
  error: (message: string, fields?: Fields) => write("error", message, fields),
}
