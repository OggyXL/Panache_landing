import { spawnSync } from "node:child_process"
import { defineConfig, devices } from "@playwright/test"

const PORT = 3100
const BASE_URL = `http://localhost:${PORT}`
const API_PORT = 8090
const API_URL = `http://localhost:${API_PORT}`

// Browsers to test: E2E_BROWSERS=chromium,firefox,webkit (CI runs all three). Chromium runs
// every test; Firefox and WebKit run the tool tests, where browser differences matter.
// Office conversion (Phase 6) runs only where LibreOffice is installed; its tests skip otherwise.
const OFFICE = spawnSync("soffice", ["--version"]).status === 0 ? "true" : "false"

const BROWSERS = (process.env.E2E_BROWSERS ?? "chromium").split(",").map((b) => b.trim())
const TOOL_TESTS = /(data-tools|image-tools|pdf-tools|workspace|security)\.spec\.ts$/
const ENGINES = {
  chromium: { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  firefox: { name: "firefox", use: { ...devices["Desktop Firefox"] }, testMatch: TOOL_TESTS },
  webkit: { name: "webkit", use: { ...devices["Desktop Safari"] }, testMatch: TOOL_TESTS },
} as const

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: BASE_URL, trace: "on-first-retry" },
  projects: BROWSERS.filter((b): b is keyof typeof ENGINES => b in ENGINES).map((b) => ENGINES[b]),
  webServer: [
    {
      // The processing API (Phase 4) with in-memory drivers, for files too large for the browser.
      command: "pnpm --filter @filemora/api dev:all",
      url: `${API_URL}/healthz`,
      timeout: 60_000,
      reuseExistingServer: !process.env.CI,
      env: {
        APP_ENV: "development",
        API_PORT: String(API_PORT),
        API_PUBLIC_URL: API_URL,
        WEB_ORIGIN: BASE_URL,
        WEB_PUBLIC_URL: BASE_URL,
        ACCOUNTS_ENABLED: "true",
        OFFICE_TOOLS_ENABLED: OFFICE,
        LOCAL_STORAGE_DIR: "../../.data/e2e/storage",
        WORKER_SCRATCH_DIR: "../../.data/e2e/scratch",
        JOB_MEMORY_MB: "1024",
      },
    },
    {
      // Production build, because SEO must be checked on what crawlers actually get.
      command: `pnpm build && pnpm start -p ${PORT}`,
      url: BASE_URL,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
      env: {
        NEXT_PUBLIC_SITE_URL: BASE_URL,
        NEXT_PUBLIC_ENABLE_INDEXING: "true",
        NEXT_PUBLIC_API_URL: API_URL,
        NEXT_PUBLIC_ACCOUNTS_ENABLED: "true",
        NEXT_PUBLIC_OFFICE_TOOLS: "true",
      },
    },
  ],
})
