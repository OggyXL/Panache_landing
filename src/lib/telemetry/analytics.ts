import type { ErrorCode } from "./error-codes"

/**
 * Privacy-friendly product analytics. Events carry only the tool id, a coarse outcome and
 * small counts: never file names, contents, sizes or error text. Nothing is sent unless an
 * analytics provider is configured (NEXT_PUBLIC_ANALYTICS_PROVIDER).
 */
export type AnalyticsEvent =
  | { name: "Tool opened"; tool: string }
  | { name: "Tool succeeded"; tool: string; files: number }
  | { name: "Tool failed"; tool: string; code: ErrorCode }
  | { name: "Files rejected"; tool: string; code: ErrorCode }

type Plausible = (name: string, options?: { props?: Record<string, string | number> }) => void
type Umami = { track: (name: string, data?: Record<string, string | number>) => void }

declare global {
  interface Window {
    plausible?: Plausible
    umami?: Umami
  }
}

/** Round counts into buckets so events can't fingerprint a visitor's batch. */
export function bucket(count: number): string {
  if (count <= 1) return "1"
  if (count <= 5) return "2-5"
  if (count <= 20) return "6-20"
  return "20+"
}

export function track(event: AnalyticsEvent): void {
  if (typeof window === "undefined") return
  const { name, ...rest } = event
  const props: Record<string, string> = {}
  for (const [key, value] of Object.entries(rest)) {
    props[key] = key === "files" ? bucket(Number(value)) : String(value)
  }
  try {
    if (window.plausible) window.plausible(name, { props })
    else if (window.umami) window.umami.track(name, props)
  } catch {
    // Analytics must never break a tool.
  }
}
