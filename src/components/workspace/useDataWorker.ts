"use client"

import { useCallback } from "react"
import type { TextResult } from "@/tools/data/result"
import { useWorkerJobs } from "./useWorkerJobs"

const CRASHED: TextResult = {
  ok: false,
  error: { message: "The tool stopped unexpectedly. Try again." },
}

/** Run a text tool in the data Web Worker. */
export function useDataWorker() {
  const run = useWorkerJobs<{ toolId: string; input: string; options: unknown }, TextResult>(
    () => new Worker(new URL("../../workers/data.worker.ts", import.meta.url), { type: "module" }),
    CRASHED,
  )
  return useCallback(
    (toolId: string, input: string, options: unknown) => run({ toolId, input, options }),
    [run],
  )
}
