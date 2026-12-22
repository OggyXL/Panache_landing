import { createServices, loadConfig, log } from "@filemora/server"
import { buildApp } from "./app"

const config = loadConfig()
const services = await createServices(config)
const app = await buildApp(services)
await app.listen({ host: "0.0.0.0", port: config.API_PORT })
log.info("api.started", {
  port: config.API_PORT,
  env: config.APP_ENV,
  database: config.DATABASE_DRIVER,
  storage: config.STORAGE_DRIVER,
})

const shutdown = async () => {
  await app.close()
  await services.close()
  process.exit(0)
}
process.on("SIGTERM", () => void shutdown())
process.on("SIGINT", () => void shutdown())
