import cors from "@fastify/cors"
import rateLimit from "@fastify/rate-limit"
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify"
import { z } from "zod"
import {
  AppError,
  createJobRequest,
  createUploadRequest,
  downloadRequest,
  isAppError,
} from "@filemora/shared"
import {
  LocalStorage,
  SERVER_TOOLS,
  authenticate,
  contentDisposition,
  cancelJob,
  completeUpload,
  createDownload,
  createJob,
  createSession,
  createUpload,
  deleteFile,
  effectiveTool,
  getFileStatus,
  getJob,
  log,
  randomId,
  safeEqual,
  usageSummary,
  type Services,
} from "@filemora/server"

const idParam = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/) })
const toolPatch = z.object({
  enabled: z.boolean().optional(),
  limits: z
    .object({
      maxBytes: z.number().int().positive().optional(),
      maxFiles: z.number().int().positive().optional(),
      maxPages: z.number().int().positive().optional(),
      maxPixels: z.number().int().positive().optional(),
    })
    .optional(),
})

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) throw new AppError("VALIDATION_FAILED")
  return result.data
}

/** Build the /api/v1 server. Drivers come from `services`, so tests can use in-memory ones. */
export async function buildApp(services: Services): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
    bodyLimit: 64 * 1024,
    genReqId: () => randomId().slice(0, 16),
    trustProxy: true,
  })

  // Accept an empty JSON body as {} (POST actions like /complete and /cancel have none).
  app.removeContentTypeParser("application/json")
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_request, body, done) => {
    if (body === "") return done(null, {})
    try {
      done(null, JSON.parse(body as string))
    } catch {
      done(new AppError("VALIDATION_FAILED", "The request body isn't valid JSON."), undefined)
    }
  })

  const origins = services.config.WEB_ORIGIN.split(",").map((o) => o.trim())
  await app.register(cors, {
    origin: origins,
    methods: ["GET", "POST", "PATCH", "DELETE", "PUT"],
    maxAge: 600,
  })
  await app.register(rateLimit, { max: 300, timeWindow: "1 minute" })

  app.addHook("onSend", async (_request, reply) => {
    reply.header("Cache-Control", "no-store")
    reply.header("X-Content-Type-Options", "nosniff")
  })

  app.setErrorHandler((error, request, reply) => {
    let appError: AppError
    if (isAppError(error)) appError = error
    else if ((error as { statusCode?: number }).statusCode === 413)
      appError = new AppError("LIMIT_EXCEEDED")
    else if ((error as { statusCode?: number }).statusCode === 429)
      appError = new AppError("RATE_LIMITED")
    else if ((error as { statusCode?: number }).statusCode === 400)
      appError = new AppError("VALIDATION_FAILED")
    else {
      log.error("api.unexpected", {
        requestId: request.id,
        route: request.routeOptions.url,
        error: String(error).slice(0, 300),
      })
      appError = new AppError("INTERNAL")
    }
    void reply.status(appError.status).send({
      error: { code: appError.code, message: appError.message, requestId: request.id },
    })
  })
  app.setNotFoundHandler((request, reply) => {
    void reply
      .status(404)
      .send({ error: { code: "NOT_FOUND", message: "Not found.", requestId: request.id } })
  })

  const session = (request: FastifyRequest) => authenticate(services, request.headers.authorization)
  const admin = (request: FastifyRequest) => {
    const token = services.config.ADMIN_TOKEN
    const given = request.headers.authorization?.replace(/^Bearer /, "") ?? ""
    if (!token || !safeEqual(given, token)) throw new AppError("NOT_FOUND")
  }

  // Health: liveness, and readiness of every dependency.
  app.get("/healthz", async () => ({ ok: true }))
  app.get("/readyz", async (_request, reply) => {
    const [database, storage, scanner] = await Promise.all([
      services.store.ping(),
      services.storage.ping().catch(() => false),
      services.scanner.ping().catch(() => false),
    ])
    const ok = database && storage && scanner
    return reply.status(ok ? 200 : 503).send({ ok, checks: { database, storage, scanner } })
  })

  await app.register(
    async (v1) => {
      v1.post(
        "/sessions",
        { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
        async (_request, reply) => reply.status(201).send(await createSession(services)),
      )

      v1.get("/tools", async () => ({
        tools: await Promise.all(
          SERVER_TOOLS.map(async (t) => {
            const tool = (await effectiveTool(services.store, t.toolId))!
            return { toolId: tool.toolId, enabled: tool.enabled, limits: tool.limits }
          }),
        ),
      }))

      v1.get("/usage", async (request) => usageSummary(services, (await session(request)).id))

      v1.post("/uploads", async (request, reply) => {
        const s = await session(request)
        return reply
          .status(201)
          .send(await createUpload(services, s, parse(createUploadRequest, request.body)))
      })
      v1.post("/uploads/:id/complete", async (request, reply) => {
        const s = await session(request)
        return reply
          .status(202)
          .send(await completeUpload(services, s, parse(idParam, request.params).id))
      })
      v1.get("/files/:id", async (request) =>
        getFileStatus(services, await session(request), parse(idParam, request.params).id),
      )
      v1.delete("/files/:id", async (request, reply) => {
        const s = await session(request)
        const { deleted } = await deleteFile(services, s, parse(idParam, request.params).id)
        return reply.status(202).send({ deleted })
      })

      v1.post("/jobs", async (request, reply) => {
        const s = await session(request)
        const job = await createJob(services, s, parse(createJobRequest, request.body))
        return reply.status(202).send({ ...job, statusUrl: `/api/v1/jobs/${job.jobId}` })
      })
      v1.get("/jobs/:id", async (request) =>
        getJob(services, await session(request), parse(idParam, request.params).id),
      )
      v1.post("/jobs/:id/cancel", async (request, reply) => {
        const s = await session(request)
        return reply
          .status(202)
          .send(await cancelJob(services, s, parse(idParam, request.params).id))
      })
      v1.post("/jobs/:id/download", async (request) => {
        const s = await session(request)
        const { fileId } = parse(downloadRequest, request.body)
        return createDownload(services, s, parse(idParam, request.params).id, fileId)
      })

      // Admin: kill switch and limits, without a deploy. Hidden (404) unless ADMIN_TOKEN is set and matches.
      v1.get("/admin/tools", async (request) => {
        admin(request)
        return {
          tools: await Promise.all(
            SERVER_TOOLS.map((t) => effectiveTool(services.store, t.toolId)),
          ),
          overrides: await services.store.listToolOverrides(),
        }
      })
      v1.patch("/admin/tools/:toolId", async (request) => {
        admin(request)
        const { toolId } = request.params as { toolId: string }
        if (!SERVER_TOOLS.some((t) => t.toolId === toolId)) throw new AppError("NOT_FOUND")
        const patch = parse(toolPatch, request.body)
        const current = await services.store.getToolOverride(toolId)
        const override = {
          toolId,
          enabled: patch.enabled ?? current?.enabled ?? true,
          limits: { ...current?.limits, ...patch.limits },
          updatedAt: new Date(),
          updatedBy: "admin-token",
        }
        await services.store.saveToolOverride(override)
        await services.store.insertAudit({
          action: "tool.update",
          subject: toolId,
          detail: JSON.stringify(patch),
          at: new Date(),
        })
        log.info("admin.tool_updated", { toolId, enabled: override.enabled })
        return effectiveTool(services.store, toolId)
      })
      v1.get("/admin/metrics", async (request) => {
        admin(request)
        const queues = Object.fromEntries(
          await Promise.all(
            (["validate", "image", "pdf"] as const).map(
              async (q) => [q, await services.queue.stats(q)] as const,
            ),
          ),
        )
        return { queues, store: await services.store.stats(new Date()) }
      })

      // Development storage: signed PUT/GET on the local disk. Only with STORAGE_DRIVER=local.
      if (services.storage instanceof LocalStorage) {
        const storage = services.storage
        await v1.register(async (local) => {
          local.addContentTypeParser("*", (_request, payload, done) => done(null, payload))
          local.put("/local-storage/*", { bodyLimit: 1024 ** 3 }, async (request, reply) => {
            const key = (request.params as { "*": string })["*"]
            const signed = storage.verify("put", key, request.query as Record<string, string>)
            if (!signed) throw new AppError("FORBIDDEN")
            const size = Number(signed.size)
            if (Number(request.headers["content-length"]) !== size)
              throw new AppError("LIMIT_EXCEEDED")
            const written = await storage.writeStream(
              key,
              request.body as import("node:stream").Readable,
              size,
            )
            if (written !== size) {
              await storage.delete(key)
              throw new AppError("LIMIT_EXCEEDED")
            }
            return reply.status(200).send()
          })
          local.get("/local-storage/*", async (request, reply) => {
            const key = (request.params as { "*": string })["*"]
            const signed = storage.verify("get", key, request.query as Record<string, string>)
            if (!signed) throw new AppError("FORBIDDEN")
            reply.header("Content-Type", signed.type || "application/octet-stream")
            reply.header("Content-Disposition", contentDisposition(signed.name || "download"))
            return reply.send(await storage.stream(key))
          })
        })
      }
    },
    { prefix: "/api/v1" },
  )

  return app
}
