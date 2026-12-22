/// <reference lib="webworker" />
import { csvToXlsx } from "@/tools/csv-to-xlsx/process"
import { csvToXlsxOptions } from "@/tools/csv-to-xlsx/schema"
import { runTextTool } from "@/tools/data/runner"

export type DataWorkerRequest = {
  id: number
  toolId: string
  input: string
  options: unknown
  /** For binary outputs: the name to give the result (e.g. the sheet name). */
  name?: string
}

// Runs data tools off the main thread, so a large file never freezes the page.
self.onmessage = (event: MessageEvent<DataWorkerRequest>) => {
  const { id, toolId, input, options, name } = event.data
  if (toolId === "csv-to-xlsx") {
    const parsed = csvToXlsxOptions.safeParse(options ?? {})
    const result = parsed.success
      ? csvToXlsx(input, parsed.data, name)
      : { ok: false as const, error: { message: "Those options aren't valid." } }
    // The workbook bytes are transferred, not copied.
    self.postMessage({ id, result }, result.ok ? [result.bytes.buffer as ArrayBuffer] : [])
    return
  }
  self.postMessage({ id, result: runTextTool(toolId, input, options) })
}
