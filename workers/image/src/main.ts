import { createServices, loadConfig, log, startWorker } from "@filemora/server"
import { processImage } from "./process"

/**
 * Image worker: consumes the "image" queue (and "validate", to check uploads). Runs each job in
 * a worker thread with memory and time limits; stops cleanly on SIGTERM.
 */
const config = loadConfig()
const services = await createServices(config)
// tsx runs the TypeScript source; the bundled build ships thread.mjs next to main.mjs.
const threadEntry = new URL(
  import.meta.url.endsWith(".ts") ? "./thread.ts" : "./thread.mjs",
  import.meta.url,
)
const worker = startWorker(services, ["image", "validate"], {
  processor: processImage,
  threadEntry,
})
log.info("worker.started", {
  queue: "image",
  concurrency: config.WORKER_CONCURRENCY,
  env: config.APP_ENV,
})

const shutdown = async (signal: string) => {
  log.info("worker.stopping", { signal })
  await worker.stop()
  await services.close()
  process.exit(0)
}
process.on("SIGTERM", () => void shutdown("SIGTERM"))
process.on("SIGINT", () => void shutdown("SIGINT"))
