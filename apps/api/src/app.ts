import cors from "@fastify/cors"
import rateLimit from "@fastify/rate-limit"
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify"
import { z } from "zod"
import {
  AppError,
  changePasswordRequest,
  checkoutRequest,
  createJobRequest,
  createUploadRequest,
  deleteAccountRequest,
  downloadRequest,
  emailRequest,
  historyQuery,
  isAppError,
  loginRequest,
  preferencesRequest,
  registerRequest,
  resetPasswordRequest,
  tokenRequest,
} from "@filemora/shared"
import {
  LocalStorage,
  LogMailer,
  SERVER_TOOLS,
  SESSION_COOKIE,
  authenticate,
  changePassword,
  clearHistory,
  deleteAccount,
  handleWebhook,
  listHistory,
  login,
  logout,
  me,
  openBillingPortal,
  planCatalog,
  register,
  requestPasswordReset,
  requireAccounts,
  resendVerification,
  resetPassword,
  startCheckout,
  updatePreferences,
  verifyEmail,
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
    // Account sessions use an HttpOnly cookie, sent only to these origins.
    credentials: true,
    maxAge: 600,
  })

  // CSRF: a request that carries the account cookie (or signs in) and changes something must
  // come from the website itself. SameSite=Lax already blocks most of this; this is the backstop.
  const unsafe = new Set(["POST", "PUT", "PATCH", "DELETE"])
  app.addHook("onRequest", async (request) => {
    if (!unsafe.has(request.method)) return
    const url = request.url
    const cookieAuth =
      !request.headers.authorization && request.headers.cookie?.includes(`${SESSION_COOKIE}=`)
    if (!cookieAuth && !url.startsWith("/api/v1/auth/")) return
    const origin = request.headers.origin
    if (!origin || !origins.includes(origin)) throw new AppError("FORBIDDEN")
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

  const session = (request: FastifyRequest) =>
    authenticate(services, request.headers.authorization, request.headers.cookie)

  const secureCookie = services.config.API_PUBLIC_URL.startsWith("https://")
  const cookie = (value: string, maxAgeSeconds: number) =>
    [
      `${SESSION_COOKIE}=${value}`,
      "Path=/api/v1",
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${maxAgeSeconds}`,
      ...(secureCookie ? ["Secure"] : []),
    ].join("; ")
  const signIn = (reply: FastifyReply, token: string, expiresAt: Date) =>
    reply.header("Set-Cookie", cookie(token, Math.floor((expiresAt.getTime() - Date.now()) / 1000)))
  const signOut = (reply: FastifyReply) => reply.header("Set-Cookie", cookie("", 0))
  const strict = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } })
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
            const tool = (await effectiveTool(services, t.toolId))!
            return { toolId: tool.toolId, enabled: tool.enabled, limits: tool.limits }
          }),
        ),
      }))

      v1.get("/usage", async (request) => usageSummary(services, await session(request)))
      v1.get("/plans", async () => planCatalog(services))

      // Accounts (optional; anonymous use keeps working). Sessions are HttpOnly cookies.
      v1.post("/auth/register", strict(10), async (request, reply) => {
        const result = await register(services, parse(registerRequest, request.body))
        signIn(reply, result.token, result.session.expiresAt)
        return reply.status(201).send({ user: result.user })
      })
      v1.post("/auth/login", strict(10), async (request, reply) => {
        const result = await login(services, parse(loginRequest, request.body))
        signIn(reply, result.token, result.session.expiresAt)
        return reply.send({ user: result.user })
      })
      v1.post("/auth/logout", async (request, reply) => {
        const s = await session(request).catch(() => null)
        if (s?.userId) await logout(services, s)
        signOut(reply)
        return reply.status(204).send()
      })
      v1.post("/auth/verify-email", strict(20), async (request) =>
        verifyEmail(services, parse(tokenRequest, request.body).token),
      )
      v1.post("/auth/resend-verification", strict(5), async (request, reply) => {
        requireAccounts(services)
        await resendVerification(services, await session(request))
        return reply.status(202).send({ sent: true })
      })
      v1.post("/auth/forgot-password", strict(5), async (request, reply) => {
        await requestPasswordReset(services, parse(emailRequest, request.body).email)
        return reply.status(202).send({ sent: true })
      })
      v1.post("/auth/reset-password", strict(10), async (request, reply) => {
        await resetPassword(services, parse(resetPasswordRequest, request.body))
        signOut(reply)
        return reply.status(204).send()
      })

      v1.get("/me", async (request) => {
        requireAccounts(services)
        return me(services, await session(request))
      })
      v1.patch("/me/preferences", async (request) =>
        updatePreferences(
          services,
          await session(request),
          parse(preferencesRequest, request.body),
        ),
      )
      v1.post("/me/password", strict(10), async (request, reply) => {
        await changePassword(
          services,
          await session(request),
          parse(changePasswordRequest, request.body),
        )
        return reply.status(204).send()
      })
      v1.delete("/me", strict(5), async (request, reply) => {
        const s = await session(request)
        const result = await deleteAccount(
          services,
          s,
          parse(deleteAccountRequest, request.body).password,
        )
        signOut(reply)
        return reply.send(result)
      })

      v1.get("/history", async (request) =>
        listHistory(services, await session(request), parse(historyQuery, request.query)),
      )
      v1.delete("/history", async (request, reply) =>
        reply.status(202).send(await clearHistory(services, await session(request))),
      )

      // Billing. Plans change only from verified webhooks and reconciliation, never redirects.
      v1.post("/billing/checkout", strict(10), async (request, reply) =>
        reply
          .status(201)
          .send(
            await startCheckout(
              services,
              await session(request),
              parse(checkoutRequest, request.body),
            ),
          ),
      )
      v1.post("/billing/portal", strict(10), async (request) =>
        openBillingPortal(services, await session(request)),
      )
      await v1.register(async (hooks) => {
        // The signature covers the exact bytes, so the body is kept raw.
        hooks.removeAllContentTypeParsers()
        hooks.addContentTypeParser(
          "*",
          { parseAs: "buffer", bodyLimit: 1024 * 1024 },
          (_r, body, done) => done(null, body),
        )
        hooks.post("/webhooks/payments/:provider", async (request, reply) => {
          const { provider } = request.params as { provider: string }
          if (!services.billing || provider !== services.billing.name)
            throw new AppError("NOT_FOUND")
          await handleWebhook(services, request.body as Buffer, request.headers)
          return reply.status(204).send()
        })
      })

      // Development only: read emails the log mailer kept (for local testing and e2e tests).
      const devEnv = services.config.APP_ENV === "development" || services.config.APP_ENV === "test"
      if (devEnv && services.mailer instanceof LogMailer) {
        const outbox = services.mailer.outbox
        v1.get("/dev/emails", async (request) => {
          const { to } = parse(z.object({ to: z.string().email() }), request.query)
          return { emails: outbox.filter((e) => e.to === to.toLowerCase()).slice(-5) }
        })
      }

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
          tools: await Promise.all(SERVER_TOOLS.map((t) => effectiveTool(services, t.toolId))),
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
        return effectiveTool(services, toolId)
      })
      v1.get("/admin/metrics", async (request) => {
        admin(request)
        const queues = Object.fromEntries(
          await Promise.all(
            (["validate", "image", "pdf", "office"] as const).map(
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
