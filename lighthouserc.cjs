// Lighthouse CI: mobile scores for one page of each kind, on the production build.
// Run with `pnpm lighthouse` after `pnpm build`. Targets come from PROJECT_FLOW.md, Phase 3.
const PORT = 3200
const BASE = `http://localhost:${PORT}`

module.exports = {
  ci: {
    collect: {
      startServerCommand: `pnpm start -p ${PORT}`,
      startServerReadyPattern: "Ready",
      url: [
        `${BASE}/`,
        `${BASE}/tools`,
        `${BASE}/tools/pdf`,
        `${BASE}/tools/data/json-formatter`,
        `${BASE}/tools/image/resize-image`,
        `${BASE}/tools/pdf/merge-pdf`,
        `${BASE}/privacy`,
      ],
      numberOfRuns: 1,
      settings: {
        // Mobile emulation and throttling are Lighthouse's defaults.
        chromeFlags: "--headless=new --no-sandbox",
        // Indexing is off on local builds, so the robots check would always fail here.
        skipAudits: ["is-crawlable"],
      },
    },
    assert: {
      assertions: {
        "categories:performance": ["error", { minScore: 0.9 }],
        "categories:accessibility": ["error", { minScore: 0.95 }],
        "categories:best-practices": ["error", { minScore: 0.9 }],
        "categories:seo": ["error", { minScore: 0.9 }],
        "largest-contentful-paint": ["error", { maxNumericValue: 2500 }],
        "cumulative-layout-shift": ["error", { maxNumericValue: 0.1 }],
        "total-blocking-time": ["error", { maxNumericValue: 300 }],
      },
    },
    upload: { target: "filesystem", outputDir: ".lighthouseci" },
  },
}
