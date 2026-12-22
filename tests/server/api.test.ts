import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { PDFDocument, StandardFonts } from "pdf-lib"
import sharp from "sharp"
import { afterEach, describe, expect, it } from "vitest"
import {
  createServices,
  handleJob,
  handleValidation,
  loadConfig,
  runIsolated,
  runJanitor,
  type Processor,
  type Services,
} from "@filemora/server"
import { buildApp } from "../../apps/api/src/app"

type FastifyInstance = Awaited<ReturnType<typeof buildApp>>
type Auth = { authorization: string }
import { processImage } from "../../workers/image/src/process"
import { processPdf } from "../../workers/pdf/src/process"

const ADMIN = "admin-token-for-tests-0123456789"
const cleanup: (() => Promise<void>)[] = []
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()!()
})

async function setup(env: Record<string, string> = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), "filemora-"))
  const config = loadConfig({
    APP_ENV: "test",
    LOCAL_STORAGE_DIR: path.join(dir, "storage"),
    WORKER_SCRATCH_DIR: path.join(dir, "scratch"),
    WORKER_ISOLATION: "inline",
    ADMIN_TOKEN: ADMIN,
    ...env,
  })
  const services = await createServices(config)
  const app = await buildApp(services)
  cleanup.push(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  return { app, services, dir }
}

async function newSession(app: FastifyInstance) {
  const res = await app.inject({ method: "POST", url: "/api/v1/sessions" })
  expect(res.statusCode).toBe(201)
  return { authorization: `Bearer ${res.json().token}` }
}

let keyCounter = 0
const key = () => `key-${Date.now()}-${keyCounter++}`

/** Create an upload intent, PUT the bytes to the signed URL, and complete it. */
async function upload(
  app: FastifyInstance,
  auth: Auth,
  toolId: string,
  name: string,
  bytes: Uint8Array,
) {
  const intent = await app.inject({
    method: "POST",
    url: "/api/v1/uploads",
    headers: auth,
    payload: { toolId, name, size: bytes.length, idempotencyKey: key() },
  })
  expect(intent.statusCode, intent.body).toBe(201)
  const { fileId, uploadUrl, headers } = intent.json()
  const url = new URL(uploadUrl)
  const put = await app.inject({
    method: "PUT",
    url: url.pathname + url.search,
    headers: { ...headers, "content-length": String(bytes.length) },
    payload: Buffer.from(bytes),
  })
  expect(put.statusCode, put.body).toBe(200)
  const done = await app.inject({
    method: "POST",
    url: `/api/v1/uploads/${fileId}/complete`,
    headers: auth,
  })
  expect(done.statusCode).toBe(202)
  return fileId as string
}

/** Run everything waiting in a queue through the real handlers. */
async function drain(
  services: Services,
  queue: "validate" | "pdf" | "image",
  processor?: Processor,
) {
  for (;;) {
    const lease = await services.queue.lease(queue, 60_000)
    if (!lease) return
    if (queue === "validate") await handleValidation(services, lease)
    else await handleJob(services, lease, { processor: processor! })
  }
}

async function pdfBytes(pages: number, label = "Page") {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (let i = 0; i < pages; i++)
    doc.addPage([300, 400]).drawText(`${label} ${i + 1}`, { x: 20, y: 300, size: 18, font })
  return doc.save()
}

async function createJob(
  app: FastifyInstance,
  auth: Auth,
  toolId: string,
  inputFileIds: string[],
  options = {},
  idempotencyKey = key(),
) {
  return app.inject({
    method: "POST",
    url: "/api/v1/jobs",
    headers: auth,
    payload: { toolId, inputFileIds, options, idempotencyKey },
  })
}

describe("end to end", () => {
  it("merges PDFs: upload, validate, process, download", async () => {
    const { app, services } = await setup()
    const auth = await newSession(app)
    const a = await upload(app, auth, "merge-pdf", "a.pdf", await pdfBytes(1, "A"))
    const b = await upload(app, auth, "merge-pdf", "b.pdf", await pdfBytes(2, "B"))
    expect((await app.inject({ url: `/api/v1/files/${a}`, headers: auth })).json().state).toBe(
      "validating",
    )
    await drain(services, "validate")
    expect((await app.inject({ url: `/api/v1/files/${a}`, headers: auth })).json().state).toBe(
      "ready",
    )

    const created = await createJob(app, auth, "merge-pdf", [b, a])
    expect(created.statusCode).toBe(202)
    const { jobId, status } = created.json()
    expect(status).toBe("queued")
    await drain(services, "pdf", processPdf)

    const job = (await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: auth })).json()
    expect(job.status).toBe("succeeded")
    expect(job.result.files).toHaveLength(1)
    expect(job.result.files[0].name).toBe("merged.pdf")

    const link = await app.inject({
      method: "POST",
      url: `/api/v1/jobs/${jobId}/download`,
      headers: auth,
      payload: { fileId: job.result.files[0].fileId },
    })
    expect(link.statusCode).toBe(200)
    const url = new URL(link.json().url)
    const file = await app.inject({ url: url.pathname + url.search })
    expect(file.headers["content-disposition"]).toContain('filename="merged.pdf"')
    const merged = await PDFDocument.load(file.rawPayload)
    expect(merged.getPageCount()).toBe(3)
  })

  it("converts a large image to AVIF, which browsers can't write", async () => {
    const { app, services } = await setup()
    const auth = await newSession(app)
    const png = await sharp({
      create: { width: 640, height: 480, channels: 3, background: "#5b52df" },
    })
      .png()
      .toBuffer()
    const fileId = await upload(app, auth, "convert-image", "photo.png", png)
    await drain(services, "validate")
    const { jobId } = (
      await createJob(app, auth, "convert-image", [fileId], { format: "avif", quality: 0.6 })
    ).json()
    await drain(services, "image", processImage)
    const job = (await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: auth })).json()
    expect(job.status, JSON.stringify(job)).toBe("succeeded")
    expect(job.result.files[0].name).toBe("photo.avif")
  })
})

describe("access control (no IDOR)", () => {
  it("never shows or changes another session's files and jobs", async () => {
    const { app, services } = await setup()
    const owner = await newSession(app)
    const other = await newSession(app)
    const fileId = await upload(app, owner, "rotate-pdf", "doc.pdf", await pdfBytes(1))
    await drain(services, "validate")
    const { jobId } = (await createJob(app, owner, "rotate-pdf", [fileId])).json()
    await drain(services, "pdf", processPdf)
    const output = (await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: owner })).json()
      .result.files[0].fileId

    const attempts = [
      app.inject({ url: `/api/v1/files/${fileId}`, headers: other }),
      app.inject({ method: "DELETE", url: `/api/v1/files/${fileId}`, headers: other }),
      app.inject({ method: "POST", url: `/api/v1/uploads/${fileId}/complete`, headers: other }),
      app.inject({ url: `/api/v1/jobs/${jobId}`, headers: other }),
      app.inject({ method: "POST", url: `/api/v1/jobs/${jobId}/cancel`, headers: other }),
      app.inject({
        method: "POST",
        url: `/api/v1/jobs/${jobId}/download`,
        headers: other,
        payload: { fileId: output },
      }),
      createJob(app, other, "rotate-pdf", [fileId]),
    ]
    for (const res of await Promise.all(attempts)) {
      expect(res.statusCode, res.body).toBe(404)
      expect(res.json().error.code).toBe("NOT_FOUND")
    }
    // The owner still has everything.
    expect((await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: owner })).json().status).toBe(
      "succeeded",
    )
  })

  it("requires a valid session", async () => {
    const { app } = await setup()
    for (const authorization of [undefined, "Bearer nope", "Basic abc"]) {
      const res = await app.inject({
        url: "/api/v1/usage",
        headers: authorization ? { authorization } : {},
      })
      expect(res.statusCode).toBe(401)
    }
  })
})

describe("upload intents are checked before any bytes are sent", () => {
  it("rejects oversized, wrong-type, unknown and disabled tools", async () => {
    const { app } = await setup()
    const auth = await newSession(app)
    const intent = (payload: object) =>
      app.inject({ method: "POST", url: "/api/v1/uploads", headers: auth, payload })
    const base = { toolId: "rotate-pdf", name: "a.pdf", size: 1000, idempotencyKey: key() }

    expect((await intent({ ...base, size: 600 * 1024 * 1024 })).json().error.code).toBe(
      "LIMIT_EXCEEDED",
    )
    expect(
      (await intent({ ...base, idempotencyKey: key(), name: "a.exe" })).json().error.code,
    ).toBe("UNSUPPORTED_FORMAT")
    expect(
      (await intent({ ...base, idempotencyKey: key(), toolId: "json-formatter" })).statusCode,
    ).toBe(422)
    expect((await intent({ ...base, idempotencyKey: "bad key!" })).statusCode).toBe(422)

    const off = await app.inject({
      method: "PATCH",
      url: "/api/v1/admin/tools/rotate-pdf",
      headers: { authorization: `Bearer ${ADMIN}` },
      payload: { enabled: false },
    })
    expect(off.statusCode).toBe(200)
    const disabled = await intent({ ...base, idempotencyKey: key() })
    expect(disabled.statusCode).toBe(403)
    expect(disabled.json().error.code).toBe("TOOL_DISABLED")
  })

  it("returns the same upload for a repeated idempotency key", async () => {
    const { app } = await setup()
    const auth = await newSession(app)
    const payload = { toolId: "rotate-pdf", name: "a.pdf", size: 100, idempotencyKey: key() }
    const first = await app.inject({
      method: "POST",
      url: "/api/v1/uploads",
      headers: auth,
      payload,
    })
    const second = await app.inject({
      method: "POST",
      url: "/api/v1/uploads",
      headers: auth,
      payload,
    })
    expect(second.json().fileId).toBe(first.json().fileId)
  })

  it("enforces the daily quota", async () => {
    const { app } = await setup({ QUOTA_BYTES_PER_DAY: "1500" })
    const auth = await newSession(app)
    const intent = (size: number) =>
      app.inject({
        method: "POST",
        url: "/api/v1/uploads",
        headers: auth,
        payload: { toolId: "rotate-pdf", name: "a.pdf", size, idempotencyKey: key() },
      })
    expect((await intent(1000)).statusCode).toBe(201)
    const over = await intent(1000)
    expect(over.statusCode).toBe(429)
    expect(over.json().error.code).toBe("QUOTA_EXCEEDED")
  })
})

describe("signed storage URLs", () => {
  it("refuse tampered signatures and the wrong size", async () => {
    const { app } = await setup()
    const auth = await newSession(app)
    const intent = await app.inject({
      method: "POST",
      url: "/api/v1/uploads",
      headers: auth,
      payload: { toolId: "rotate-pdf", name: "a.pdf", size: 10, idempotencyKey: key() },
    })
    const url = new URL(intent.json().uploadUrl)
    const tampered = await app.inject({
      method: "PUT",
      url: url.pathname + url.search.replace("size=10", "size=99"),
      headers: { "content-length": "99" },
      payload: Buffer.alloc(99),
    })
    expect(tampered.statusCode).toBe(403)
    const wrongSize = await app.inject({
      method: "PUT",
      url: url.pathname + url.search,
      headers: { "content-length": "20" },
      payload: Buffer.alloc(20),
    })
    expect(wrongSize.statusCode).toBe(413)
  })
})

describe("validation and failures are safe", () => {
  it("rejects disguised files and deletes their bytes", async () => {
    const { app, services } = await setup()
    const auth = await newSession(app)
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } })
      .png()
      .toBuffer()
    const fileId = await upload(app, auth, "rotate-pdf", "fake.pdf", png)
    await drain(services, "validate")
    const status = (await app.inject({ url: `/api/v1/files/${fileId}`, headers: auth })).json()
    expect(status.state).toBe("rejected")
    expect(status.error.code).toBe("UNSUPPORTED_FORMAT")
    const record = await services.store.getFile(fileId)
    expect(await services.storage.head(record!.objectKey)).toBeNull()
    expect((await createJob(app, auth, "rotate-pdf", [fileId])).json().error.code).toBe(
      "UNSUPPORTED_FORMAT",
    )
  })

  it("rejects files the malware scanner flags", async () => {
    const { app, services } = await setup()
    services.scanner = {
      name: "stub",
      ping: async () => true,
      scan: async (body) => (body.resume(), { clean: false, signature: "Eicar-Test" }),
    }
    const auth = await newSession(app)
    const fileId = await upload(app, auth, "rotate-pdf", "a.pdf", await pdfBytes(1))
    await drain(services, "validate")
    expect(
      (await app.inject({ url: `/api/v1/files/${fileId}`, headers: auth })).json().error.code,
    ).toBe("MALWARE_DETECTED")
  })

  it("fails damaged and encrypted PDFs with stable codes, and cleans scratch space", async () => {
    const { app, services, dir } = await setup()
    const auth = await newSession(app)
    const encrypted = new TextEncoder().encode(
      "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\n3 0 obj<</Filter/Standard/V 1/R 2/O(x)/U(x)/P -4>>endobj\ntrailer<</Root 1 0 R/Encrypt 3 0 R>>\n%%EOF",
    )
    const cases = [
      ["damaged.pdf", new TextEncoder().encode("%PDF-1.7 not really a pdf"), "INVALID_FILE"],
      ["secret.pdf", encrypted, "ENCRYPTED_FILE"],
    ] as const
    for (const [name, bytes, code] of cases) {
      const fileId = await upload(app, auth, "rotate-pdf", name, bytes)
      await drain(services, "validate")
      const { jobId } = (await createJob(app, auth, "rotate-pdf", [fileId])).json()
      await drain(services, "pdf", processPdf)
      const job = (await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: auth })).json()
      expect(job.status).toBe("failed")
      expect(job.error.code).toBe(code)
    }
    expect(await readdir(path.join(dir, "scratch"))).toEqual([])
  })

  it("refuses decompression-bomb images before decoding them", async () => {
    const { app, services } = await setup()
    const auth = await newSession(app)
    // A real PNG header claiming 60,000 × 60,000 pixels (3.6 gigapixels).
    const bomb = await sharp({ create: { width: 1, height: 1, channels: 3, background: "#fff" } })
      .png()
      .toBuffer()
    bomb.writeUInt32BE(60_000, 16)
    bomb.writeUInt32BE(60_000, 20)
    const fileId = await upload(app, auth, "resize-image", "bomb.png", bomb)
    await drain(services, "validate")
    const { jobId } = (await createJob(app, auth, "resize-image", [fileId], { width: 100 })).json()
    await drain(services, "image", processImage)
    const job = (await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: auth })).json()
    expect(job.status).toBe("failed")
    expect(["LIMIT_EXCEEDED", "INVALID_FILE"]).toContain(job.error.code)
  })

  it("returns the same job for a repeated key, validates options, and honours cancel", async () => {
    const { app, services } = await setup()
    const auth = await newSession(app)
    const fileId = await upload(app, auth, "rotate-pdf", "a.pdf", await pdfBytes(1))
    await drain(services, "validate")
    expect(
      (await createJob(app, auth, "rotate-pdf", [fileId], { angle: "45" })).json().error.code,
    ).toBe("VALIDATION_FAILED")

    const idem = key()
    const first = (await createJob(app, auth, "rotate-pdf", [fileId], {}, idem)).json()
    const again = (await createJob(app, auth, "rotate-pdf", [fileId], {}, idem)).json()
    expect(again.jobId).toBe(first.jobId)

    const cancel = await app.inject({
      method: "POST",
      url: `/api/v1/jobs/${first.jobId}/cancel`,
      headers: auth,
    })
    expect(cancel.json().status).toBe("cancelled")
    await drain(services, "pdf", processPdf)
    expect(
      (await app.inject({ url: `/api/v1/jobs/${first.jobId}`, headers: auth })).json().status,
    ).toBe("cancelled")
  })
})

describe("deletion", () => {
  it("deletes results after 24 hours, abandoned uploads after 1 hour, and orphans", async () => {
    const { app, services } = await setup()
    const auth = await newSession(app)
    const fileId = await upload(app, auth, "rotate-pdf", "a.pdf", await pdfBytes(1))
    await drain(services, "validate")
    const { jobId } = (await createJob(app, auth, "rotate-pdf", [fileId])).json()
    await drain(services, "pdf", processPdf)
    const job = await services.store.getJob(jobId)
    const keys = await Promise.all(
      [...job!.inputFileIds, ...job!.outputFileIds].map(
        async (id) => (await services.store.getFile(id))!.objectKey,
      ),
    )

    // An upload that never completes.
    const abandoned = (
      await app.inject({
        method: "POST",
        url: "/api/v1/uploads",
        headers: auth,
        payload: { toolId: "rotate-pdf", name: "x.pdf", size: 5, idempotencyKey: key() },
      })
    ).json().fileId

    const early = await runJanitor(services, new Date(Date.now() + 30 * 60 * 1000))
    expect(early.jobsExpired).toBe(0)

    const later = await runJanitor(services, new Date(Date.now() + 25 * 60 * 60 * 1000))
    expect(later.jobsExpired).toBe(1)
    expect((await services.store.getFile(abandoned))!.state).toBe("deleted")
    for (const k of keys) expect(await services.storage.head(k)).toBeNull()
    expect((await services.store.getJob(jobId))!.status).toBe("expired")
    // The anonymous session (24 hours) has expired by now too.
    expect(later.sessionsDeleted).toBe(1)
    expect((await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: auth })).statusCode).toBe(401)
  })

  it("lets the owner delete a file at once", async () => {
    const { app, services } = await setup()
    const auth = await newSession(app)
    const fileId = await upload(app, auth, "rotate-pdf", "a.pdf", await pdfBytes(1))
    const objectKey = (await services.store.getFile(fileId))!.objectKey
    expect(
      (await app.inject({ method: "DELETE", url: `/api/v1/files/${fileId}`, headers: auth }))
        .statusCode,
    ).toBe(202)
    expect(await services.storage.head(objectKey)).toBeNull()
    expect((await app.inject({ url: `/api/v1/files/${fileId}`, headers: auth })).statusCode).toBe(
      410,
    )
  })

  it("requeues jobs whose worker died", async () => {
    const { app, services } = await setup()
    const auth = await newSession(app)
    const fileId = await upload(app, auth, "rotate-pdf", "a.pdf", await pdfBytes(1))
    await drain(services, "validate")
    const { jobId } = (await createJob(app, auth, "rotate-pdf", [fileId])).json()
    const lease = await services.queue.lease("pdf", 60_000)
    await services.store.updateJob(jobId, ["queued"], {
      status: "processing",
      startedAt: new Date(),
      attempts: 1,
    })
    await lease!.ack() // the worker "crashed" after taking the job
    const report = await runJanitor(services, new Date(Date.now() + 60 * 60 * 1000))
    expect(report.jobsRequeued).toBe(1)
    await drain(services, "pdf", processPdf)
    expect((await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: auth })).json().status).toBe(
      "succeeded",
    )
  })
})

describe("isolation limits", () => {
  const input = {
    toolId: "x",
    options: {},
    inputs: [],
    outDir: tmpdir(),
    limits: { maxBytes: 1, maxFiles: 1 },
  }

  it("stops a processor that runs too long", async () => {
    const entry = new URL("./fixtures/spin-thread.mjs", import.meta.url)
    await expect(runIsolated(entry, input, { timeoutMs: 300, memoryMb: 64 })).rejects.toMatchObject(
      { code: "PROCESSOR_TIMEOUT" },
    )
  })

  it("stops a processor that uses too much memory", async () => {
    const entry = new URL("./fixtures/hog-thread.mjs", import.meta.url)
    await expect(
      runIsolated(entry, input, { timeoutMs: 20_000, memoryMb: 32 }),
    ).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" })
  }, 30_000)
})

describe("configuration and admin", () => {
  it("refuses unsafe production configuration", () => {
    expect(() => loadConfig({ APP_ENV: "production" })).toThrow(
      /DATABASE_DRIVER=memory isn't allowed/,
    )
    expect(() =>
      loadConfig({
        APP_ENV: "production",
        DATABASE_DRIVER: "mongodb",
        DATABASE_URL: "mongodb://db",
        QUEUE_DRIVER: "mongodb",
        STORAGE_DRIVER: "s3",
        S3_BUCKET: "b",
        SIGNING_SECRET: "x".repeat(40),
      }),
    ).toThrow(/MALWARE_SCANNER=clamav is required/)
    expect(() => loadConfig({ DATABASE_DRIVER: "mongodb" })).toThrow(/DATABASE_URL is required/)
  })

  it("hides admin routes without the token and caps limit changes at the tested maximum", async () => {
    const { app, services } = await setup()
    expect((await app.inject({ url: "/api/v1/admin/tools" })).statusCode).toBe(404)
    expect(
      (
        await app.inject({
          url: "/api/v1/admin/tools",
          headers: { authorization: "Bearer wrong-token-0000000000000" },
        })
      ).statusCode,
    ).toBe(404)
    const res = await app.inject({
      method: "PATCH",
      url: "/api/v1/admin/tools/merge-pdf",
      headers: { authorization: `Bearer ${ADMIN}` },
      payload: { limits: { maxFiles: 5, maxBytes: 10 ** 12 } },
    })
    expect(res.json().limits.maxFiles).toBe(5)
    expect(res.json().limits.maxBytes).toBe(500 * 1024 * 1024)
    expect((services.store as unknown as { audit: unknown[] }).audit).toHaveLength(1)
  })
})
