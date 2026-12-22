import { redact } from "@/lib/redact"

const MAX_REPORTS_PER_PAGE = 5
let sent = 0

export type ClientErrorReport = {
  message: string
  stack?: string
  /** Page path only: no query string or hash. */
  path: string
  /** Where the error was caught. */
  source: "window" | "promise" | "worker" | "react"
}

/**
 * Send a redacted error report to our own endpoint. At most a few per page view, and
 * nothing that names the visitor's files.
 */
export function reportClientError(error: unknown, source: ClientErrorReport["source"]): void {
  if (typeof window === "undefined" || sent >= MAX_REPORTS_PER_PAGE) return
  sent++
  const err = error instanceof Error ? error : new Error(String(error))
  const report: ClientErrorReport = {
    message: redact(err.message || "Unknown error", 500),
    stack: err.stack ? redact(err.stack, 4000) : undefined,
    path: window.location.pathname,
    source,
  }
  try {
    void fetch("/api/client-errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
      keepalive: true,
    }).catch(() => {})
  } catch {
    // Reporting must never throw.
  }
}
