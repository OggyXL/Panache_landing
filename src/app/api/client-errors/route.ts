import { after } from "next/server"
import { z } from "zod"
import { redact } from "@/lib/redact"

const MAX_BODY = 8 * 1024
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 20

const reportSchema = z.object({
  message: z.string().max(1000),
  stack: z.string().max(5000).optional(),
  path: z
    .string()
    .max(300)
    .regex(/^\/[^?#]*$/),
  source: z.enum(["window", "promise", "worker", "react"]),
})

// Per-instance rate limit: good enough to stop one client flooding the logs.
const hits = new Map<string, { count: number; since: number }>()

function limited(key: string): boolean {
  const now = Date.now()
  const entry = hits.get(key)
  if (!entry || now - entry.since > WINDOW_MS) {
    hits.set(key, { count: 1, since: now })
    if (hits.size > 10_000) hits.clear()
    return false
  }
  entry.count++
  return entry.count > MAX_PER_WINDOW
}

/**
 * Receives redacted client error reports and writes them to the server log (Vercel logs).
 * Set ERROR_REPORT_WEBHOOK_URL to also forward each report as JSON.
 */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  if (limited(ip)) return new Response(null, { status: 429 })

  const length = Number(request.headers.get("content-length") ?? 0)
  if (length > MAX_BODY) return new Response(null, { status: 413 })
  const text = await request.text()
  if (text.length > MAX_BODY) return new Response(null, { status: 413 })

  let parsed
  try {
    parsed = reportSchema.safeParse(JSON.parse(text))
  } catch {
    return new Response(null, { status: 400 })
  }
  if (!parsed.success) return new Response(null, { status: 400 })

  // Redact again on the server: never trust the client to have done it.
  const report = {
    type: "client-error",
    message: redact(parsed.data.message, 500),
    stack: parsed.data.stack ? redact(parsed.data.stack, 4000) : undefined,
    path: parsed.data.path,
    source: parsed.data.source,
    userAgent: request.headers.get("user-agent")?.slice(0, 200),
    at: new Date().toISOString(),
  }
  console.error(JSON.stringify(report))

  const webhook = process.env.ERROR_REPORT_WEBHOOK_URL
  if (webhook) {
    after(async () => {
      await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(report),
      }).catch(() => {})
    })
  }
  return new Response(null, { status: 204 })
}
