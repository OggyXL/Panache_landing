"use client"

import { useEffect } from "react"
import { reportClientError } from "@/lib/telemetry/report-error"

/** Reports uncaught errors and rejected promises, redacted (see src/lib/redact.ts). */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      // Ignore errors from scripts on other origins (extensions, analytics).
      if (event.filename && !event.filename.startsWith(window.location.origin)) return
      reportClientError(event.error ?? event.message, "window")
    }
    const onRejection = (event: PromiseRejectionEvent) => reportClientError(event.reason, "promise")
    window.addEventListener("error", onError)
    window.addEventListener("unhandledrejection", onRejection)
    return () => {
      window.removeEventListener("error", onError)
      window.removeEventListener("unhandledrejection", onRejection)
    }
  }, [])
  return null
}
