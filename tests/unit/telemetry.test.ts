import { describe, expect, it } from "vitest"
import { contentSecurityPolicy, securityHeaders } from "@/config/csp"
import { redact } from "@/lib/redact"
import { bucket } from "@/lib/telemetry/analytics"
import { classifyError } from "@/lib/telemetry/error-codes"

describe("redact", () => {
  it("removes file names, blob URLs, e-mail addresses and query strings", () => {
    expect(redact("Failed to read Tax Return 2024.pdf and scan_01.JPEG")).toBe(
      "Failed to read Tax Return [file] and [file]",
    )
    expect(redact("at blob:https://filemora.app/1234-abcd:1:2")).toBe("at [blob]")
    expect(redact("contact ada@example.com")).toBe("contact [email]")
    expect(redact("GET https://filemora.app/tools/pdf?file=secret#x failed")).toBe(
      "GET https://filemora.app/tools/pdf failed",
    )
  })

  it("keeps ordinary code locations and caps the length", () => {
    expect(redact("TypeError at chunk-abc123.js:10:5")).toBe("TypeError at chunk-abc123.js:10:5")
    expect(redact("x".repeat(5000), 100)).toHaveLength(100)
  })
})

describe("classifyError", () => {
  it.each([
    ["secret.pdf is password-protected or encrypted, so it can't be changed here.", "encrypted"],
    ["big.png is 30 MB. This tool accepts files up to 25 MB.", "too_large"],
    ["The image is 10000 × 10000 pixels, more than the 50 megapixel limit.", "too_large"],
    ["This tool works on one file at a time.", "too_many_files"],
    ["empty.json is empty.", "empty"],
    ["photo.pdf is in PNG format. This tool accepts PDF.", "wrong_format"],
    ["bad.pdf couldn't be opened. It may be damaged or not a real PDF.", "damaged"],
    ['Line 2, column 8: Unexpected "}": expected a value.', "invalid_input"],
    ["This browser can't save WebP images.", "unsupported_browser"],
    ["Something odd", "other"],
  ])("%s → %s", (message, code) => {
    expect(classifyError(message)).toBe(code)
  })
})

describe("bucket", () => {
  it("rounds counts so events can't single out a batch", () => {
    expect([1, 3, 12, 50].map(bucket)).toEqual(["1", "2-5", "6-20", "20+"])
  })
})

describe("Content Security Policy", () => {
  it("locks down everything except what the tools need", () => {
    const csp = contentSecurityPolicy({ isDev: false, isHttps: true })
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'")
    expect(csp).not.toContain("'unsafe-eval'")
    expect(csp).toContain("worker-src 'self' blob:")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("upgrade-insecure-requests")
  })

  it("allows the analytics origin only when configured, and eval only in development", () => {
    const csp = contentSecurityPolicy({
      isDev: true,
      isHttps: false,
      analyticsSrc: "https://plausible.io/js/script.js",
    })
    expect(csp).toContain("'unsafe-eval'")
    expect(csp).toMatch(/script-src [^;]*https:\/\/plausible\.io/)
    expect(csp).toMatch(/connect-src 'self' https:\/\/plausible\.io/)
    expect(csp).not.toContain("upgrade-insecure-requests")
    expect(
      contentSecurityPolicy({ isDev: false, isHttps: false, analyticsSrc: "not a url" }),
    ).not.toContain("not a url")
  })

  it("sends HSTS only over HTTPS", () => {
    const keys = (isHttps: boolean) => securityHeaders({ isDev: false, isHttps }).map((h) => h.key)
    expect(keys(true)).toContain("Strict-Transport-Security")
    expect(keys(false)).not.toContain("Strict-Transport-Security")
  })
})
