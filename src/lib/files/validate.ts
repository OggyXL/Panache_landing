import { formatBytes } from "./format-bytes"
import { FORMATS, formatLabels } from "@/tools/formats"
import type { FileFormat, ToolLimits } from "@/tools/types"

export type FileLike = { name: string; size: number }

export type SelectionResult<T extends FileLike> = {
  accepted: T[]
  errors: string[]
}

/**
 * Check new files against a tool's count and size limits before reading them.
 * `existing` is how many files are already queued.
 */
export function checkSelection<T extends FileLike>(
  files: T[],
  existing: number,
  limits: ToolLimits,
): SelectionResult<T> {
  const accepted: T[] = []
  const errors: string[] = []
  const room = Math.max(0, limits.maxFiles - existing)

  for (const file of files) {
    if (file.size === 0) {
      errors.push(`${file.name} is empty.`)
    } else if (file.size > limits.maxBytes) {
      errors.push(
        `${file.name} is ${formatBytes(file.size)}. This tool accepts files up to ${formatBytes(limits.maxBytes)}.`,
      )
    } else {
      accepted.push(file)
    }
  }

  if (accepted.length > room) {
    const skipped = accepted.length - room
    errors.push(
      limits.maxFiles === 1
        ? "This tool works on one file at a time. Remove the current file to add another."
        : `This tool takes up to ${limits.maxFiles} files at once, so ${skipped} ${skipped === 1 ? "file was" : "files were"} not added.`,
    )
    accepted.length = room
  }
  return { accepted, errors }
}

/** The error for a file whose detected format the tool doesn't accept, or null if it's fine. */
export function formatError(
  name: string,
  detected: FileFormat | null,
  inputs: FileFormat[],
): string | null {
  if (detected && inputs.includes(detected)) return null
  const expected = formatLabels(inputs)
  return detected
    ? `${name} is in ${FORMATS[detected].label} format. This tool accepts ${expected}.`
    : `${name} doesn't look like a supported file. This tool accepts ${expected}.`
}
