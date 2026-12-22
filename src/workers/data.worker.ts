/// <reference lib="webworker" />
import { runTextTool } from "@/tools/data/runner"

export type DataWorkerRequest = { id: number; toolId: string; input: string; options: unknown }

// Runs data tools off the main thread, so a large file never freezes the page.
self.onmessage = (event: MessageEvent<DataWorkerRequest>) => {
  const { id, toolId, input, options } = event.data
  self.postMessage({ id, result: runTextTool(toolId, input, options) })
}
