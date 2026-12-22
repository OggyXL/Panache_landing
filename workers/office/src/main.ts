import { createServices, loadConfig, log, startWorker } from "@filemora/server"
import { createOfficeProcessor } from "./process"

/**
 * Office worker (Phase 6): consumes the "office" queue and converts documents, spreadsheets and
 * presentations with LibreOffice. Each conversion is a separate LibreOffice process with its
 * own hardened profile, time limit and memory limit (see process.ts); the container has no
 * network. Stops cleanly on SIGTERM.
 */
const config = loadConfig()
if (!config.OFFICE_TOOLS_ENABLED) {
  log.warn("worker.office_disabled", {
    hint: "Set OFFICE_TOOLS_ENABLED=true on the API and worker",
  })
}
const services = await createServices(config)
const worker = startWorker(services, ["office"], {
  processor: createOfficeProcessor({
    binary: config.LIBREOFFICE_PATH,
    memoryMb: config.JOB_MEMORY_MB,
  }),
})
log.info("worker.started", {
  queue: "office",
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
