/// <reference lib="webworker" />
import { runPdfTool } from "@/tools/pdf/runner"
import type { PdfInput } from "@/tools/pdf/result"
import type { ToolLimits } from "@/tools/types"

export type PdfJob = { toolId: string; inputs: PdfInput[]; options: unknown; limits: ToolLimits }

// Runs PDF tools (pdf-lib) off the main thread, so large documents never freeze the page.
self.onmessage = async (event: MessageEvent<PdfJob & { id: number }>) => {
  const { id, toolId, inputs, options, limits } = event.data
  const result = await runPdfTool(toolId, inputs, options, limits)
  const transfer = result.ok ? result.files.map((f) => f.bytes.buffer as ArrayBuffer) : []
  self.postMessage({ id, result }, transfer)
}
