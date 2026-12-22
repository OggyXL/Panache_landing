import { createServices, loadConfig, log, runJanitor, startWorker } from "@filemora/server"
import { processImage } from "../../../workers/image/src/process"
import { createOfficeProcessor } from "../../../workers/office/src/process"
import { processPdf } from "../../../workers/pdf/src/process"
import { buildApp } from "./app"

/**
 * Development: API, image and PDF workers and the janitor in one process, so the in-memory
 * database and queue are shared. No MongoDB, S3 or ClamAV needed. Never use in production:
 * run the services separately (see infra/README.md).
 */
const config = loadConfig()
if (config.APP_ENV === "production" || config.APP_ENV === "staging") {
  throw new Error("dev-all is for development only")
}
const services = await createServices(config)
const app = await buildApp(services)
await app.listen({ host: "0.0.0.0", port: config.API_PORT })

const here = (file: string) => new URL(`../../../workers/${file}`, import.meta.url)
const image = startWorker(services, ["image", "validate"], {
  processor: processImage,
  threadEntry: here("image/src/thread.ts"),
})
const pdf = startWorker(services, ["pdf"], {
  processor: processPdf,
  threadEntry: here("pdf/src/thread.ts"),
})
// Office conversion needs LibreOffice installed locally (OFFICE_TOOLS_ENABLED=true).
const office = config.OFFICE_TOOLS_ENABLED
  ? startWorker(services, ["office"], {
      processor: createOfficeProcessor({
        binary: config.LIBREOFFICE_PATH,
        memoryMb: config.JOB_MEMORY_MB,
      }),
    })
  : null
const janitor = setInterval(() => void runJanitor(services).catch(() => {}), 5 * 60 * 1000)
log.info("dev-all.started", { port: config.API_PORT })

const shutdown = async () => {
  clearInterval(janitor)
  await Promise.all([image.stop(), pdf.stop(), office?.stop(), app.close()])
  await services.close()
  process.exit(0)
}
process.on("SIGTERM", () => void shutdown())
process.on("SIGINT", () => void shutdown())
