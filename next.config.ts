import type { NextConfig } from "next"
import { securityHeaders } from "./src/config/csp"

// Vercel sets VERCEL_ENV to "production", "preview" or "development". Locally it is unset.
const deployEnv = process.env.VERCEL_ENV ?? "development"
const headers = securityHeaders({
  isDev: process.env.NODE_ENV === "development",
  // Vercel deployments are HTTPS; local `next start` (and the e2e tests) are plain HTTP.
  isHttps: Boolean(process.env.VERCEL_ENV),
  analyticsSrc: process.env.NEXT_PUBLIC_ANALYTICS_SRC,
  apiUrl: process.env.NEXT_PUBLIC_API_URL,
  storageOrigin: process.env.NEXT_PUBLIC_STORAGE_ORIGIN,
})

// Keep duplicate Vercel deployment hosts out of search results when a canonical host is known.
const configuredCanonicalUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : deployEnv === "production"
      ? "https://filemora.vercel.app"
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000")
const canonicalHost = new URL(configuredCanonicalUrl).host

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Workspace packages are TypeScript source.
  transpilePackages: ["@filemora/shared"],
  // Dev only: let phones and other machines on the local network load the dev server's scripts.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  // One URL form only (no trailing slash) so every page has a single canonical URL.
  trailingSlash: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers },
      // Vercel also serves production on extra hosts (<project>-<hash>.vercel.app, git-branch
      // URLs). Those are duplicates of the canonical site: keep them out of every index.
      ...(deployEnv === "production"
        ? [
            {
              source: "/:path*",
              missing: [{ type: "host" as const, value: canonicalHost.replace(/\./g, "\\.") }],
              headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
            },
          ]
        : []),
    ]
  },
  // Add 301 redirects here whenever a URL changes, so rankings carry over.
  async redirects() {
    return []
  },
}

export default nextConfig
