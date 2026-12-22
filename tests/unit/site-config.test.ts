import { afterEach, describe, expect, it, vi } from "vitest"

// site.ts reads the environment when it loads, so each case stubs env and re-imports it.
async function loadSiteConfig(env: Record<string, string | undefined>) {
  vi.resetModules()
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
  return import("@/config/site")
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("SITE_URL", () => {
  it("uses NEXT_PUBLIC_SITE_URL without a trailing slash", async () => {
    const { SITE_URL } = await loadSiteConfig({
      NEXT_PUBLIC_SITE_URL: "https://example.com/",
      VERCEL_PROJECT_PRODUCTION_URL: "ignored.vercel.app",
    })
    expect(SITE_URL).toBe("https://example.com")
  })

  it("falls back to the Vercel production host", async () => {
    const { SITE_URL } = await loadSiteConfig({
      NEXT_PUBLIC_SITE_URL: "",
      VERCEL_PROJECT_PRODUCTION_URL: "filemora.vercel.app",
    })
    expect(SITE_URL).toBe("https://filemora.vercel.app")
  })

  it("falls back to the Filemora production URL in production builds", async () => {
    const { SITE_URL } = await loadSiteConfig({
      NODE_ENV: "production",
      NEXT_PUBLIC_SITE_URL: "",
      VERCEL_PROJECT_PRODUCTION_URL: "",
    })
    expect(SITE_URL).toBe("https://filemora.vercel.app")
  })

  it("falls back to localhost", async () => {
    const { SITE_URL } = await loadSiteConfig({
      NEXT_PUBLIC_SITE_URL: "",
      VERCEL_PROJECT_PRODUCTION_URL: "",
    })
    expect(SITE_URL).toBe("http://localhost:3000")
  })
})

describe("isIndexingEnabled", () => {
  it("is on only for a production build with indexing enabled", async () => {
    const cases = [
      { NODE_ENV: "production", NEXT_PUBLIC_ENABLE_INDEXING: "true", expected: true },
      { NODE_ENV: "production", NEXT_PUBLIC_ENABLE_INDEXING: "false", expected: false },
      { NODE_ENV: "development", NEXT_PUBLIC_ENABLE_INDEXING: "true", expected: false },
      // Vercel production is indexed by default; previews are not; "false" always wins.
      {
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_ENABLE_INDEXING: "",
        expected: true,
      },
      {
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        NEXT_PUBLIC_ENABLE_INDEXING: "",
        expected: false,
      },
      {
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_ENABLE_INDEXING: "false",
        expected: false,
      },
    ]
    for (const { expected, ...env } of cases) {
      const { isIndexingEnabled } = await loadSiteConfig(env)
      expect(isIndexingEnabled, JSON.stringify(env)).toBe(expected)
    }
  })
})
