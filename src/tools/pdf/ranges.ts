export type PageRange = { from: number; to: number }

/**
 * Parse page ranges such as "1-3, 5, 8-" (1-based, "8-" means to the end).
 * Returns the ranges in the order written, or a message explaining the first problem.
 */
export function parsePageRanges(
  text: string,
  pageCount: number,
): { ok: true; ranges: PageRange[] } | { ok: false; error: string } {
  const parts = text
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (parts.length === 0)
    return { ok: false, error: "Enter the pages you want, for example 1-3, 5." }

  const ranges: PageRange[] = []
  for (const part of parts) {
    const match = /^(\d+)\s*(?:[-–]\s*(\d*))?$/.exec(part)
    if (!match)
      return { ok: false, error: `“${part}” isn’t a page or range. Use numbers like 2 or 4-7.` }
    const from = Number(match[1])
    const to = match[2] === undefined ? from : match[2] === "" ? pageCount : Number(match[2])
    if (from < 1) return { ok: false, error: "Pages start at 1." }
    const missing = [from, to].find((n) => n > pageCount)
    if (missing) {
      return {
        ok: false,
        error: `Page ${missing} doesn’t exist: this PDF has ${pageCount} ${pageCount === 1 ? "page" : "pages"}.`,
      }
    }
    if (to < from)
      return { ok: false, error: `“${part}” goes backwards. Write the lower page first.` }
    ranges.push({ from, to })
  }
  return { ok: true, ranges }
}

/** 0-based page indexes covered by the ranges, in order. */
export function rangeIndexes(ranges: PageRange[]): number[] {
  return ranges.flatMap(({ from, to }) =>
    Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i),
  )
}
