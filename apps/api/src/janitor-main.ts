import { createServices, loadConfig, log, runJanitor } from "@filemora/server"

/**
 * Scheduled deletion. Run it from a scheduler every few minutes (`--once`), or as a long-lived
 * process that runs every JANITOR_INTERVAL_MS (default 5 minutes).
 */
const config = loadConfig()
const services = await createServices(config)
const once = process.argv.includes("--once")
const interval = Number(process.env.JANITOR_INTERVAL_MS ?? 5 * 60 * 1000)

do {
  try {
    await runJanitor(services)
  } catch (error) {
    log.error("janitor.failed", { error: String(error).slice(0, 300) })
  }
  if (!once) await new Promise((r) => setTimeout(r, interval))
} while (!once)

await services.close()
