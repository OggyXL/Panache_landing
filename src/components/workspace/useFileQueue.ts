"use client"

import { serverProcessingAvailable } from "@/lib/api/client"
import { track } from "@/lib/telemetry/analytics"
import { classifyError } from "@/lib/telemetry/error-codes"
import { useRef, useState } from "react"
import { detectFileFormat } from "@/lib/files/detect"
import { checkSelection, formatError } from "@/lib/files/validate"
import { FORMATS } from "@/tools/formats"
import type { FileFormat, ToolDef } from "@/tools/types"
import type { QueueItem } from "./FileQueue"

export type QueueEntry = {
  id: string
  file: File
  format: FileFormat | null
  checked: boolean
  /** Too large for the browser: needs server processing (Phase 4). */
  remote: boolean
}

/**
 * Files added to a tool: count and size are checked first, then each file's real format is
 * read from its first bytes. Rejected files never enter the queue; their reasons go to `errors`.
 */
export function useFileQueue(tool: ToolDef) {
  const [entries, setEntries] = useState<QueueEntry[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [message, setMessage] = useState("")
  const nextId = useRef(0)

  /** Add files; with `replace`, they take the place of everything already queued. */
  function add(files: File[], { replace = false }: { replace?: boolean } = {}) {
    // With server processing on, files up to the server limit are accepted and marked remote.
    const serverLimit = serverProcessingAvailable && tool.server ? tool.server.maxBytes : 0
    const { accepted, errors: selectionErrors } = checkSelection(
      files,
      replace ? 0 : entries.length,
      { ...tool.limits, maxBytes: Math.max(tool.limits.maxBytes, serverLimit) },
    )
    setErrors(selectionErrors)
    selectionErrors.forEach((e) =>
      track({ name: "Files rejected", tool: tool.id, code: classifyError(e) }),
    )
    if (accepted.length === 0) {
      setMessage(selectionErrors.length > 0 ? "No files were added." : "")
      return
    }
    const added: QueueEntry[] = accepted.map((file) => ({
      id: `file-${nextId.current++}`,
      file,
      format: null,
      checked: false,
      remote: file.size > tool.limits.maxBytes,
    }))
    setEntries((current) => (replace ? added : [...current, ...added]))

    void Promise.all(
      added.map(async (entry) => {
        const format = await detectFileFormat(entry.file).catch(() => null)
        return { entry, format, error: formatError(entry.file.name, format, tool.inputs) }
      }),
    ).then((results) => {
      const rejected = new Set(results.filter((r) => r.error).map((r) => r.entry.id))
      const formats = new Map(results.map((r) => [r.entry.id, r.format]))
      setEntries((current) =>
        current
          .filter((e) => !rejected.has(e.id))
          .map((e) =>
            formats.has(e.id) ? { ...e, format: formats.get(e.id)!, checked: true } : e,
          ),
      )
      const formatErrors = results.flatMap((r) => (r.error ? [r.error] : []))
      if (formatErrors.length > 0) setErrors((current) => [...current, ...formatErrors])
      formatErrors.forEach((e) =>
        track({ name: "Files rejected", tool: tool.id, code: classifyError(e) }),
      )
      const count = results.length - rejected.size
      setMessage(
        count === 0 ? "No files were added." : `${count} ${count === 1 ? "file" : "files"} added.`,
      )
    })
  }

  function remove(id: string) {
    const entry = entries.find((e) => e.id === id)
    setEntries((current) => current.filter((e) => e.id !== id))
    if (entry) setMessage(`${entry.file.name} removed.`)
  }

  /** Move a file earlier (-1) or later (+1), or to another file's place. */
  function move(id: string, to: number | { before: string }) {
    setEntries((current) => {
      const from = current.findIndex((e) => e.id === id)
      if (from < 0) return current
      const target =
        typeof to === "number" ? from + to : current.findIndex((e) => e.id === to.before)
      if (target < 0 || target >= current.length || target === from) return current
      const next = [...current]
      const [entry] = next.splice(from, 1)
      next.splice(target, 0, entry)
      return next
    })
    const entry = entries.find((e) => e.id === id)
    if (entry && typeof to === "number") {
      const position = entries.findIndex((e) => e.id === id) + to + 1
      if (position >= 1 && position <= entries.length) {
        setMessage(`${entry.file.name} moved to position ${position} of ${entries.length}.`)
      }
    }
  }

  function clear() {
    setEntries([])
    setErrors([])
  }

  const items: QueueItem[] = entries.map((e) => ({
    id: e.id,
    name: e.file.name,
    size: e.file.size,
    typeLabel: e.checked && e.format ? FORMATS[e.format].label : null,
  }))

  return {
    entries,
    items,
    errors,
    setErrors,
    message,
    setMessage,
    add,
    remove,
    move,
    clear,
    full: entries.length >= tool.limits.maxFiles,
    ready: entries.length > 0 && entries.every((e) => e.checked),
    /** Some file is too large for the browser and must go to the server. */
    needsServer: entries.some((e) => e.remote),
  }
}
