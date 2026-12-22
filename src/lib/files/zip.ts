import { zipSync } from "fflate"

/** Make names unique by adding " (2)", " (3)" … before the extension. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map((name) => {
    const key = name.toLowerCase()
    const count = seen.get(key) ?? 0
    seen.set(key, count + 1)
    if (count === 0) return name
    const dot = name.lastIndexOf(".")
    const stem = dot > 0 ? name.slice(0, dot) : name
    const ext = dot > 0 ? name.slice(dot) : ""
    let candidate = `${stem} (${count + 1})${ext}`
    while (seen.has(candidate.toLowerCase())) candidate = `${stem} (${seen.get(key)! + 1})${ext}`
    seen.set(candidate.toLowerCase(), 1)
    return candidate
  })
}

/**
 * Build a ZIP from already-compressed files (images, PDFs). Stored without recompression,
 * which is fast and loses nothing.
 */
export function makeZip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const names = uniqueNames(files.map((f) => f.name))
  const entries = Object.fromEntries(files.map((f, i) => [names[i], [f.data, { level: 0 }]]))
  return zipSync(entries as Parameters<typeof zipSync>[0])
}
