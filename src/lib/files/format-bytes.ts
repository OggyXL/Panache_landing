const UNITS = ["bytes", "KB", "MB", "GB"] as const

/** 1536 → "1.5 KB". Uses 1024 steps, matching the limits in the tool registry. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 bytes"
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? "byte" : "bytes"}`
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit++
  }
  const rounded = value >= 100 || Number.isInteger(value) ? Math.round(value) : value.toFixed(1)
  return `${rounded} ${UNITS[unit]}`
}
