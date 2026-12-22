"use client"

import type { PdfInput, PdfResult } from "@/tools/pdf/result"
import type { ToolLimits } from "@/tools/types"
import { useWorkerJobs } from "./useWorkerJobs"

const CRASHED: PdfResult = {
  ok: false,
  error:
    "The PDF tool stopped unexpectedly, probably because the file was too large. Try a smaller file.",
}

/** Run a PDF tool (pdf-lib) in the PDF Web Worker. */
export function usePdfWorker() {
  return useWorkerJobs<
    { toolId: string; inputs: PdfInput[]; options: unknown; limits: ToolLimits },
    PdfResult
  >(
    () => new Worker(new URL("../../workers/pdf.worker.ts", import.meta.url), { type: "module" }),
    CRASHED,
  )
}
