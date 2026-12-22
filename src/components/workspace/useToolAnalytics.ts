"use client"

import { useEffect } from "react"
import { track } from "@/lib/telemetry/analytics"
import { classifyError } from "@/lib/telemetry/error-codes"

/** Tool usage events: opened, succeeded (with a file-count bucket) and failed (with a code). */
export function useToolAnalytics(toolId: string) {
  useEffect(() => {
    track({ name: "Tool opened", tool: toolId })
  }, [toolId])

  return {
    succeeded: (files: number) => track({ name: "Tool succeeded", tool: toolId, files }),
    failed: (message: string) =>
      track({ name: "Tool failed", tool: toolId, code: classifyError(message) }),
    rejected: (message: string) =>
      track({ name: "Files rejected", tool: toolId, code: classifyError(message) }),
  }
}
