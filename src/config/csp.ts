/**
 * Security headers, including the Content Security Policy.
 *
 * Pages are statically generated, so per-request nonces aren't possible without making every
 * page dynamic. Following the Next.js "Without Nonces" guidance, inline scripts are allowed
 * ('unsafe-inline') for Next's own bootstrap scripts; everything else is locked down.
 */

type Options = {
  /** Development needs eval for fast refresh. */
  isDev: boolean
  /** HTTPS-only headers (HSTS, upgrade-insecure-requests) for real deployments. */
  isHttps: boolean
  /** Analytics script URL, if configured; its origin is allowed for scripts and requests. */
  analyticsSrc?: string
  /** Processing API and the storage host browsers upload to (Phase 4), if configured. */
  apiUrl?: string
  storageOrigin?: string
}

function originOf(url: string | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

export function contentSecurityPolicy({
  isDev,
  isHttps,
  analyticsSrc,
  apiUrl,
  storageOrigin,
}: Options): string {
  const analytics = originOf(analyticsSrc)
  const backend = [originOf(apiUrl), originOf(storageOrigin)].filter((o): o is string => Boolean(o))
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'wasm-unsafe-eval': PDF.js decodes some images with WebAssembly. No JavaScript eval.
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      "'wasm-unsafe-eval'",
      ...(isDev ? ["'unsafe-eval'"] : []),
      ...(analytics ? [analytics] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    // blob: previews and thumbnails made from the visitor's own files.
    "img-src": ["'self'", "blob:", "data:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(analytics ? [analytics] : []), ...backend],
    "worker-src": ["'self'", "blob:"],
    "media-src": ["'none'"],
    "object-src": ["'none'"],
    "frame-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "manifest-src": ["'self'"],
  }
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`)
  if (isHttps) policy.push("upgrade-insecure-requests")
  return policy.join("; ")
}

export function securityHeaders(options: Options): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ...(options.isHttps
      ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
      : []),
  ]
}
