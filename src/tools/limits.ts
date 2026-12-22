import { formatBytes } from "@/lib/files/format-bytes"
import { formatLabels } from "./formats"
import type { ToolDef } from "./types"

/** Accepted formats and limits in one line, e.g. "PDF · up to 100 MB per file · one file at a time". */
export function limitsHint(tool: ToolDef): string {
  const { maxBytes, maxFiles, maxPages, maxPixels } = tool.limits
  const parts = [
    formatLabels(tool.inputs),
    `up to ${formatBytes(maxBytes)} per file`,
    maxFiles > 1 ? `up to ${maxFiles} files` : "one file at a time",
  ]
  if (maxPages) parts.push(`up to ${maxPages} pages`)
  if (maxPixels) parts.push(`up to ${Math.round(maxPixels / 1_000_000)} megapixels`)
  return parts.join(" · ")
}
