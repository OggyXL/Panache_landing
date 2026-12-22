import { createHmac } from "node:crypto"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { createServer, type IncomingMessage, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"
import { PDFDocument } from "pdf-lib"
import { afterEach, describe, expect, it } from "vitest"
import {
  LogMailer,
  MemoryStore,
  createServices,
  handleJob,
  handleValidation,
  loadConfig,
  login,
  runJanitor,
  type Services,
} from "@filemora/server"
import { buildApp } from "../../apps/api/src/app"
import { processPdf } from "../../workers/pdf/src/process"

type FastifyInstance = Awaited<ReturnType<typeof buildApp>>
type Headers = Record<string, string>

const ORIGIN = "http://localhost:3000"
const WEBHOOK_SECRET = "whsec_test_secret_0123456789"
const PASSWORD = "correct horse battery"

const cleanup: (() => Promise<void>)[] = []
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()!()
})

/** A small fake of the Stripe REST API: customers, checkout, portal and subscriptions. */
type FakeSub = {
  id: string
  customer: string
  status: string
  cancel_at_period_end: boolean
  metadata: Record<string, string>
  items: { data: { price: { id: string }; current_period_end: number }[] }
}
async function fakeStripe() {
  const state = {
    customers: new Map<string, { email: string; deleted?: boolean }>(),
    subscriptions: new Map<string, FakeSub>(),
    calls: [] as string[],
  }
  const read = (req: IncomingMessage) =>
    new Promise<URLSearchParams>((resolve) => {
      let body = ""
      req.on("data", (c: Buffer) => (body += c.toString()))
      req.on("end", () => resolve(new URLSearchParams(body)))
    })
  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://stripe")
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" })
      res.end(JSON.stringify(body))
    }
    state.calls.push(`${req.method} ${url.pathname}`)
    if (req.headers.authorization !== "Bearer sk_test_fake") return send(401, {})
    const form = await read(req)
    const [, , resource, id] = url.pathname.split("/")
    if (req.method === "POST" && resource === "customers") {
      const customerId = `cus_${state.customers.size + 1}`
      state.customers.set(customerId, { email: form.get("email")! })
      return send(200, { id: customerId })
    }
    if (req.method === "DELETE" && resource === "customers") {
      state.customers.get(id)!.deleted = true
      return send(200, { id, deleted: true })
    }
    if (req.method === "POST" && url.pathname === "/v1/checkout/sessions") {
      return send(200, { id: "cs_1", url: `https://checkout.example/${form.get("customer")}` })
    }
    if (req.method === "POST" && url.pathname === "/v1/billing_portal/sessions") {
      return send(200, { url: `https://portal.example/${form.get("customer")}` })
    }
    if (req.method === "GET" && resource === "subscriptions" && !id) {
      const customer = url.searchParams.get("customer")
      return send(200, {
        data: [...state.subscriptions.values()].filter((s) => s.customer === customer),
      })
    }
    if (req.method === "DELETE" && resource === "subscriptions") {
      const sub = state.subscriptions.get(id)
      if (!sub) return send(404, {})
      sub.status = "canceled"
      return send(200, sub)
    }
    send(404, { error: { message: "unknown" } })
  })
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r))
  cleanup.push(() => new Promise((r) => server.close(() => r())))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const subscribe = (customer: string, userId: string, status = "active") => {
    const sub: FakeSub = {
      id: `sub_${state.subscriptions.size + 1}`,
      customer,
      status,
      cancel_at_period_end: false,
      metadata: { userId },
      items: {
        data: [
          {
            price: { id: "price_month" },
            current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
          },
        ],
      },
    }
    state.subscriptions.set(sub.id, sub)
    return sub
  }
  return { base, state, subscribe }
}

async function setup(env: Record<string, string> = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), "filemora-accounts-"))
  const config = loadConfig({
    APP_ENV: "test",
    LOCAL_STORAGE_DIR: path.join(dir, "storage"),
    WORKER_SCRATCH_DIR: path.join(dir, "scratch"),
    WORKER_ISOLATION: "inline",
    WEB_ORIGIN: ORIGIN,
    WEB_PUBLIC_URL: ORIGIN,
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

async function withBilling() {
  const stripe = await fakeStripe()
  const ctx = await setup({
    BILLING_PROVIDER: "stripe",
    STRIPE_SECRET_KEY: "sk_test_fake",
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    STRIPE_PRICE_PRO_MONTH: "price_month",
    STRIPE_API_BASE: stripe.base,
  })
  return { ...ctx, stripe }
}

const outbox = (services: Services) => (services.mailer as LogMailer).outbox
const tokenFrom = (services: Services, to: string, subject: RegExp) => {
  const email = outbox(services).findLast((e) => e.to === to && subject.test(e.subject))
  return email?.text.match(/#token=([A-Za-z0-9_-]+)/)?.[1]
}

function sessionCookie(res: { headers: Record<string, unknown> }) {
  const header = res.headers["set-cookie"]
  const value = Array.isArray(header) ? header[0] : (header as string)
  return value?.match(/fm_session=([^;]*)/)?.[1] ?? ""
}

/** Register and return headers that act as that browser: the cookie plus the site's Origin. */
async function account(app: FastifyInstance, email: string, password = PASSWORD) {
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    headers: { origin: ORIGIN },
    payload: { email, password },
  })
  expect(res.statusCode, res.body).toBe(201)
  return { cookie: `fm_session=${sessionCookie(res)}`, origin: ORIGIN } as Headers
}

async function signInAgain(app: FastifyInstance, email: string, password = PASSWORD) {
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    headers: { origin: ORIGIN },
    payload: { email, password },
  })
  expect(res.statusCode, res.body).toBe(200)
  return { cookie: `fm_session=${sessionCookie(res)}`, origin: ORIGIN } as Headers
}

async function verify(app: FastifyInstance, services: Services, email: string) {
  const token = tokenFrom(services, email, /Confirm/)
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/auth/verify-email",
    headers: { origin: ORIGIN },
    payload: { token },
  })
  expect(res.statusCode, res.body).toBe(200)
}

let counter = 0
const key = () => `key-${Date.now()}-${counter++}`

async function pdf(pages = 1) {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) doc.addPage([200, 200])
  return doc.save()
}

async function upload(app: FastifyInstance, headers: Headers, bytes: Uint8Array, name = "a.pdf") {
  const intent = await app.inject({
    method: "POST",
    url: "/api/v1/uploads",
    headers,
    payload: { toolId: "rotate-pdf", name, size: bytes.length, idempotencyKey: key() },
  })
  expect(intent.statusCode, intent.body).toBe(201)
  const { fileId, uploadUrl, headers: put } = intent.json()
  const url = new URL(uploadUrl)
  const res = await app.inject({
    method: "PUT",
    url: url.pathname + url.search,
    headers: { ...put, "content-length": String(bytes.length) },
    payload: Buffer.from(bytes),
  })
  expect(res.statusCode).toBe(200)
  await app.inject({ method: "POST", url: `/api/v1/uploads/${fileId}/complete`, headers })
  return fileId as string
}

async function drain(services: Services) {
  for (const queue of ["validate", "pdf"] as const) {
    for (;;) {
      const lease = await services.queue.lease(queue, 60_000)
      if (!lease) break
      if (queue === "validate") await handleValidation(services, lease)
      else await handleJob(services, lease, { processor: processPdf })
    }
  }
}

/** Upload, validate, run and finish one rotate-pdf job. Returns the job ID. */
async function finishedJob(app: FastifyInstance, services: Services, headers: Headers) {
  const fileId = await upload(app, headers, await pdf(2), "private-name.pdf")
  await drain(services)
  const job = await app.inject({
    method: "POST",
    url: "/api/v1/jobs",
    headers,
    payload: {
      toolId: "rotate-pdf",
      inputFileIds: [fileId],
      options: {},
      idempotencyKey: key(),
    },
  })
  expect(job.statusCode, job.body).toBe(202)
  await drain(services)
  return job.json().jobId as string
}

function signedWebhook(event: object, secret = WEBHOOK_SECRET, at = Date.now() / 1000) {
  const body = JSON.stringify(event)
  const t = Math.floor(at)
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")
  return { body, signature: `t=${t},v1=${v1}` }
}

async function sendWebhook(app: FastifyInstance, event: object, secret?: string, at?: number) {
  const { body, signature } = signedWebhook(event, secret, at)
  return app.inject({
    method: "POST",
    url: "/api/v1/webhooks/payments/stripe",
    headers: { "content-type": "application/json", "stripe-signature": signature },
    payload: body,
  })
}

async function storedObjects(dir: string) {
  const all = await readdir(path.join(dir, "storage"), { recursive: true }).catch(() => [])
  return all.filter((p) => /(input|output)\/[^/]+\/[^/]+$/.test(p.replaceAll("\\", "/")))
}

describe("accounts", () => {
  it("registers, signs in with an HttpOnly cookie and keeps anonymous use working", async () => {
    const { app } = await setup()
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      headers: { origin: ORIGIN },
      payload: { email: "  Ada@Example.com ", password: PASSWORD },
    })
    expect(res.statusCode).toBe(201)
    expect(res.json().user).toMatchObject({ email: "ada@example.com", plan: "free" })
    expect(JSON.stringify(res.json())).not.toMatch(/passwordHash|scrypt|fm_session/)
    const setCookie = String(res.headers["set-cookie"])
    expect(setCookie).toMatch(/HttpOnly/)
    expect(setCookie).toMatch(/SameSite=Lax/)
    expect(setCookie).toMatch(/Path=\/api\/v1/)

    const headers = { cookie: `fm_session=${sessionCookie(res)}`, origin: ORIGIN }
    const me = await app.inject({ url: "/api/v1/me", headers })
    expect(me.statusCode).toBe(200)
    expect(me.json().usage).toMatchObject({ plan: "free", limits: { jobs: 100 } })

    // Anonymous sessions still work alongside.
    const anon = await app.inject({ method: "POST", url: "/api/v1/sessions" })
    expect(anon.statusCode).toBe(201)
    const usage = await app.inject({
      url: "/api/v1/usage",
      headers: { authorization: `Bearer ${anon.json().token}` },
    })
    expect(usage.json().plan).toBe("anonymous")
    // But an anonymous session has no account pages.
    const anonMe = await app.inject({
      url: "/api/v1/history",
      headers: { authorization: `Bearer ${anon.json().token}` },
    })
    expect(anonMe.statusCode).toBe(401)
    expect(anonMe.json().error.code).toBe("SIGN_IN_REQUIRED")
  })

  it("rejects weak passwords, duplicate emails and cross-site requests", async () => {
    const { app } = await setup()
    const post = (payload: object, headers: Headers = { origin: ORIGIN }) =>
      app.inject({ method: "POST", url: "/api/v1/auth/register", headers, payload })

    expect((await post({ email: "a@example.com", password: "short" })).statusCode).toBe(422)
    const common = await post({ email: "a@example.com", password: "password123" })
    expect(common.json().error.code).toBe("WEAK_PASSWORD")
    const withEmail = await post({ email: "grace@example.com", password: "grace-hopper-1906" })
    expect(withEmail.json().error.code).toBe("WEAK_PASSWORD")

    const headers = await account(app, "a@example.com")
    const again = await post({ email: "A@example.com", password: PASSWORD })
    expect(again.statusCode).toBe(409)
    expect(again.json().error.code).toBe("EMAIL_TAKEN")

    // CSRF: sign-in and cookie-authenticated changes need the site's own Origin.
    expect((await post({ email: "b@example.com", password: PASSWORD }, {})).statusCode).toBe(403)
    const evil = await post(
      { email: "b@example.com", password: PASSWORD },
      { origin: "https://evil.example" },
    )
    expect(evil.statusCode).toBe(403)
    const csrf = await app.inject({
      method: "DELETE",
      url: "/api/v1/history",
      headers: { cookie: headers.cookie, origin: "https://evil.example" },
    })
    expect(csrf.statusCode).toBe(403)
  })

  it("gives one generic error for a wrong password or unknown email, and throttles guessing", async () => {
    const { app, services } = await setup()
    await account(app, "ada@example.com")
    const attempt = (email: string, password: string) =>
      app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        headers: { origin: ORIGIN },
        payload: { email, password },
      })
    const wrong = await attempt("ada@example.com", "not the password")
    const unknown = await attempt("nobody@example.com", "not the password")
    expect(wrong.statusCode).toBe(401)
    expect(unknown.statusCode).toBe(401)
    expect(wrong.json().error.message).toBe(unknown.json().error.message)

    // Per-account throttle (independent of the per-IP rate limit): 10 failures, then refused
    // even with the right password until the window passes.
    for (let i = 0; i < 9; i++) {
      await expect(
        login(services, { email: "ada@example.com", password: "wrong" }),
      ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" })
    }
    await expect(
      login(services, { email: "ada@example.com", password: PASSWORD }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" })
  })

  it("verifies email with a single-use link token", async () => {
    const { app, services } = await setup()
    const headers = await account(app, "ada@example.com")
    const token = tokenFrom(services, "ada@example.com", /Confirm/)
    expect(token).toBeTruthy()
    // The link puts the token in the fragment, never in the query string.
    expect(outbox(services).at(-1)!.text).toContain(`${ORIGIN}/verify-email#token=`)

    const post = () =>
      app.inject({
        method: "POST",
        url: "/api/v1/auth/verify-email",
        headers: { origin: ORIGIN },
        payload: { token },
      })
    expect((await post()).json().user.emailVerified).toBe(true)
    const reused = await post()
    expect(reused.statusCode).toBe(400)
    expect(reused.json().error.code).toBe("INVALID_TOKEN")
    expect((await app.inject({ url: "/api/v1/me", headers })).json().user.emailVerified).toBe(true)
  })

  it("resets a password by email and signs out every device", async () => {
    const { app, services } = await setup()
    const laptop = await account(app, "ada@example.com")
    const phone = await signInAgain(app, "ada@example.com")
    const forgot = (email: string) =>
      app.inject({
        method: "POST",
        url: "/api/v1/auth/forgot-password",
        headers: { origin: ORIGIN },
        payload: { email },
      })
    // Same answer for unknown emails, and no email sent.
    const before = outbox(services).length
    expect((await forgot("nobody@example.com")).statusCode).toBe(202)
    expect(outbox(services).length).toBe(before)
    expect((await forgot("ada@example.com")).statusCode).toBe(202)
    const token = tokenFrom(services, "ada@example.com", /Reset/)

    const reset = await app.inject({
      method: "POST",
      url: "/api/v1/auth/reset-password",
      headers: { origin: ORIGIN },
      payload: { token, password: "a brand new passphrase" },
    })
    expect(reset.statusCode).toBe(204)
    expect((await app.inject({ url: "/api/v1/me", headers: laptop })).statusCode).toBe(401)
    expect((await app.inject({ url: "/api/v1/me", headers: phone })).statusCode).toBe(401)
    expect(outbox(services).at(-1)!.subject).toMatch(/password was changed/)

    const replay = await app.inject({
      method: "POST",
      url: "/api/v1/auth/reset-password",
      headers: { origin: ORIGIN },
      payload: { token, password: "another passphrase!" },
    })
    expect(replay.json().error.code).toBe("INVALID_TOKEN")
    await signInAgain(app, "ada@example.com", "a brand new passphrase")
  })

  it("changes the password, keeping this device signed in and signing out the others", async () => {
    const { app } = await setup()
    const laptop = await account(app, "ada@example.com")
    const phone = await signInAgain(app, "ada@example.com")
    const change = (currentPassword: string) =>
      app.inject({
        method: "POST",
        url: "/api/v1/me/password",
        headers: laptop,
        payload: { currentPassword, newPassword: "a brand new passphrase" },
      })
    expect((await change("wrong")).statusCode).toBe(401)
    expect((await change(PASSWORD)).statusCode).toBe(204)
    expect((await app.inject({ url: "/api/v1/me", headers: laptop })).statusCode).toBe(200)
    expect((await app.inject({ url: "/api/v1/me", headers: phone })).statusCode).toBe(401)
  })

  it("logs out by revoking the session and clearing the cookie", async () => {
    const { app } = await setup()
    const headers = await account(app, "ada@example.com")
    const out = await app.inject({ method: "POST", url: "/api/v1/auth/logout", headers })
    expect(out.statusCode).toBe(204)
    expect(String(out.headers["set-cookie"])).toMatch(/fm_session=;.*Max-Age=0/)
    expect((await app.inject({ url: "/api/v1/me", headers })).statusCode).toBe(401)
  })

  it("shares an account's files and jobs across its devices, and with nobody else", async () => {
    const { app, services } = await setup()
    const laptop = await account(app, "ada@example.com")
    const phone = await signInAgain(app, "ada@example.com")
    const other = await account(app, "eve@example.com")
    const anon = await app.inject({ method: "POST", url: "/api/v1/sessions" })
    const anonymous = { authorization: `Bearer ${anon.json().token}` }

    const jobId = await finishedJob(app, services, laptop)
    expect((await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: phone })).json().status).toBe(
      "succeeded",
    )
    for (const intruder of [other, anonymous]) {
      const res = await app.inject({ url: `/api/v1/jobs/${jobId}`, headers: intruder })
      expect(res.statusCode).toBe(404)
    }
  })

  it("is off when ACCOUNTS_ENABLED=false", async () => {
    const { app } = await setup({ ACCOUNTS_ENABLED: "false" })
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      headers: { origin: ORIGIN },
      payload: { email: "a@example.com", password: PASSWORD },
    })
    expect(res.statusCode).toBe(404)
    expect(res.json().error.code).toBe("ACCOUNTS_DISABLED")
  })
})

describe("quota", () => {
  it("never lets concurrent requests overshoot the limit (store)", async () => {
    const store = new MemoryStore()
    const results = await Promise.all(
      Array.from({ length: 200 }, () =>
        store.tryAddUsage("s", "2026-01-01", { jobs: 1, bytes: 10 }, { jobs: 50, bytes: 10_000 }),
      ),
    )
    expect(results.filter(Boolean)).toHaveLength(50)
    expect(await store.getUsage("s", "2026-01-01")).toEqual({ jobs: 50, bytes: 500 })
  })

  it("enforces the job quota exactly under concurrent job requests", async () => {
    const { app, services } = await setup({ QUOTA_JOBS_PER_DAY: "5" })
    const anon = await app.inject({ method: "POST", url: "/api/v1/sessions" })
    const headers = { authorization: `Bearer ${anon.json().token}` }
    const files = []
    for (let i = 0; i < 12; i++) files.push(await upload(app, headers, await pdf()))
    await drain(services)

    const responses = await Promise.all(
      files.map((fileId) =>
        app.inject({
          method: "POST",
          url: "/api/v1/jobs",
          headers,
          payload: {
            toolId: "rotate-pdf",
            inputFileIds: [fileId],
            options: {},
            idempotencyKey: key(),
          },
        }),
      ),
    )
    const codes = responses.map((r) => r.statusCode)
    expect(codes.filter((c) => c === 202)).toHaveLength(5)
    expect(codes.filter((c) => c === 429)).toHaveLength(7)
    expect((await app.inject({ url: "/api/v1/usage", headers })).json().used.jobs).toBe(5)
    // Refused jobs left their files free for a later job.
    const free = await services.store.getFile(
      files[responses.findIndex((r) => r.statusCode === 429)],
    )
    expect(free?.jobId).toBeUndefined()
  })

  it("lets only one of many concurrent jobs claim the same file", async () => {
    const { app, services } = await setup()
    const anon = await app.inject({ method: "POST", url: "/api/v1/sessions" })
    const headers = { authorization: `Bearer ${anon.json().token}` }
    const fileId = await upload(app, headers, await pdf())
    await drain(services)
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        app.inject({
          method: "POST",
          url: "/api/v1/jobs",
          headers,
          payload: {
            toolId: "rotate-pdf",
            inputFileIds: [fileId],
            options: {},
            idempotencyKey: key(),
          },
        }),
      ),
    )
    expect(responses.filter((r) => r.statusCode === 202)).toHaveLength(1)
    expect(responses.filter((r) => r.statusCode === 409)).toHaveLength(9)
    // Only the job that ran counted against the quota.
    expect((await app.inject({ url: "/api/v1/usage", headers })).json().used.jobs).toBe(1)
  })

  it("counts an account's usage across its devices, with its plan's limits", async () => {
    const { app, services } = await setup()
    const laptop = await account(app, "ada@example.com")
    const phone = await signInAgain(app, "ada@example.com")
    await finishedJob(app, services, laptop)
    const usage = (await app.inject({ url: "/api/v1/usage", headers: phone })).json()
    expect(usage).toMatchObject({ plan: "free", used: { jobs: 1 }, limits: { jobs: 100 } })
  })
})

describe("history", () => {
  it("records metadata only, pages newest first, and respects opting out", async () => {
    const { app, services } = await setup()
    const headers = await account(app, "ada@example.com")
    const jobs = []
    for (let i = 0; i < 3; i++) jobs.push(await finishedJob(app, services, headers))

    const first = await app.inject({ url: "/api/v1/history?limit=2", headers })
    expect(first.statusCode).toBe(200)
    const page = first.json()
    expect(page.items).toHaveLength(2)
    expect(page.items[0]).toMatchObject({ toolId: "rotate-pdf", status: "succeeded", fileCount: 1 })
    expect(page.items[0].inputBytes).toBeGreaterThan(0)
    expect(page.items[0].outputBytes).toBeGreaterThan(0)
    // No file names, options or IDs that lead to files.
    expect(JSON.stringify(page)).not.toMatch(/private-name|options|jobId|fileId/)
    const second = await app.inject({
      url: `/api/v1/history?limit=2&cursor=${page.nextCursor}`,
      headers,
    })
    expect(second.json().items).toHaveLength(1)
    expect(second.json().nextCursor).toBeUndefined()
    const ids = [...page.items, ...second.json().items].map((i: { id: string }) => i.id)
    expect(new Set(ids).size).toBe(3)

    // Opting out deletes what was kept and stops recording.
    const off = await app.inject({
      method: "PATCH",
      url: "/api/v1/me/preferences",
      headers,
      payload: { keepHistory: false },
    })
    expect(off.json().user.preferences.keepHistory).toBe(false)
    await finishedJob(app, services, headers)
    expect((await app.inject({ url: "/api/v1/history", headers })).json().items).toHaveLength(0)
  })

  it("clears history together with every file still stored", async () => {
    const { app, services, dir } = await setup()
    const headers = await account(app, "ada@example.com")
    await finishedJob(app, services, headers)
    await finishedJob(app, services, headers)
    expect((await storedObjects(dir)).length).toBe(4) // 2 inputs + 2 outputs

    const cleared = await app.inject({ method: "DELETE", url: "/api/v1/history", headers })
    expect(cleared.statusCode).toBe(202)
    expect(cleared.json()).toMatchObject({ entries: 2, filesDeleted: 4 })
    expect(await storedObjects(dir)).toEqual([])
    expect((await app.inject({ url: "/api/v1/history", headers })).json().items).toEqual([])
  })
})

describe("billing", () => {
  it("lists plans, and needs a verified email before checkout", async () => {
    const { app, services, stripe } = await withBilling()
    const plans = (await app.inject({ url: "/api/v1/plans" })).json().plans
    expect(plans.find((p: { code: string }) => p.code === "pro")).toMatchObject({
      available: true,
      intervals: ["month"],
    })

    const headers = await account(app, "ada@example.com")
    const early = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers,
      payload: { planCode: "pro" },
    })
    expect(early.json().error.code).toBe("EMAIL_NOT_VERIFIED")

    await verify(app, services, "ada@example.com")
    const checkout = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers,
      payload: { planCode: "pro" },
    })
    expect(checkout.statusCode, checkout.body).toBe(201)
    expect(checkout.json().checkoutUrl).toBe("https://checkout.example/cus_1")
    expect(stripe.state.customers.get("cus_1")?.email).toBe("ada@example.com")
    // Starting a checkout (or landing on the success page) changes nothing by itself.
    expect((await app.inject({ url: "/api/v1/me", headers })).json().user.plan).toBe("free")
  })

  it("upgrades only on a verified webhook, using the provider's own records", async () => {
    const { app, services, stripe } = await withBilling()
    const headers = await account(app, "ada@example.com")
    await verify(app, services, "ada@example.com")
    await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers,
      payload: { planCode: "pro" },
    })
    const userId = (await app.inject({ url: "/api/v1/me", headers })).json().user.id
    stripe.subscribe("cus_1", userId)
    const event = {
      id: "evt_1",
      type: "checkout.session.completed",
      data: { object: { id: "cs_1", customer: "cus_1", client_reference_id: userId } },
    }

    // Wrong secret, and a valid signature replayed too late, are both refused.
    expect((await sendWebhook(app, event, "whsec_wrong")).statusCode).toBe(403)
    expect(
      (await sendWebhook(app, event, WEBHOOK_SECRET, Date.now() / 1000 - 600)).statusCode,
    ).toBe(403)
    expect((await app.inject({ url: "/api/v1/me", headers })).json().user.plan).toBe("free")

    expect((await sendWebhook(app, event)).statusCode).toBe(204)
    const me = (await app.inject({ url: "/api/v1/me", headers })).json()
    expect(me.user).toMatchObject({ plan: "pro", billing: { status: "active", manageable: true } })
    expect(me.usage.limits.jobs).toBe(1000)

    // A stale "deleted" event can't downgrade: the provider still says active.
    const stale = await sendWebhook(app, {
      id: "evt_2",
      type: "customer.subscription.deleted",
      data: { object: { id: "sub_1", customer: "cus_1", status: "canceled" } },
    })
    expect(stale.statusCode).toBe(204)
    expect((await app.inject({ url: "/api/v1/me", headers })).json().user.plan).toBe("pro")

    const portal = await app.inject({ method: "POST", url: "/api/v1/billing/portal", headers })
    expect(portal.json().url).toBe("https://portal.example/cus_1")
  })

  it("processes each webhook event once and records each payment once", async () => {
    const { app, services, stripe } = await withBilling()
    const headers = await account(app, "ada@example.com")
    await verify(app, services, "ada@example.com")
    await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers,
      payload: { planCode: "pro" },
    })
    const userId = (await app.inject({ url: "/api/v1/me", headers })).json().user.id
    stripe.subscribe("cus_1", userId)
    const invoice = (eventId: string) => ({
      id: eventId,
      type: "invoice.paid",
      data: {
        object: {
          id: "in_1",
          customer: "cus_1",
          subscription: "sub_1",
          status: "paid",
          amount_paid: 900,
          currency: "usd",
        },
      },
    })
    for (let i = 0; i < 3; i++)
      expect((await sendWebhook(app, invoice("evt_inv"))).statusCode).toBe(204)
    const listCalls = () => stripe.state.calls.filter((c) => c === "GET /v1/subscriptions").length
    const afterFirst = listCalls()
    // Redelivered event: acknowledged, not processed again.
    expect(afterFirst).toBe(1)
    // The same invoice in a different event: still one payment record.
    await sendWebhook(app, invoice("evt_inv_2"))
    const payments = await services.store.listPayments(userId)
    expect(payments).toHaveLength(1)
    expect(payments[0]).toMatchObject({ amountMinor: 900, currency: "usd", status: "paid" })
    expect((await app.inject({ url: "/api/v1/me", headers })).json().user.plan).toBe("pro")
  })

  it("reconciles with the provider when a webhook was missed", async () => {
    const { app, services, stripe } = await withBilling()
    const headers = await account(app, "ada@example.com")
    await verify(app, services, "ada@example.com")
    await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers,
      payload: { planCode: "pro" },
    })
    const userId = (await app.inject({ url: "/api/v1/me", headers })).json().user.id
    const sub = stripe.subscribe("cus_1", userId)

    // No webhook ever arrives; the janitor's reconciliation finds the subscription.
    const first = await runJanitor(services)
    expect(first.billingChecked).toBe(1)
    expect((await app.inject({ url: "/api/v1/me", headers })).json().user.plan).toBe("pro")

    // Cancelled at the provider, webhook lost: the next reconciliation downgrades.
    sub.status = "canceled"
    await runJanitor(services, new Date(Date.now() + 7 * 3600 * 1000))
    expect((await app.inject({ url: "/api/v1/me", headers })).json().user.plan).toBe("free")
  })

  it("is unavailable without a provider", async () => {
    const { app } = await setup()
    const headers = await account(app, "ada@example.com")
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers,
      payload: { planCode: "pro" },
    })
    expect(res.json().error.code).toBe("BILLING_UNAVAILABLE")
    const plans = (await app.inject({ url: "/api/v1/plans" })).json().plans
    expect(plans.find((p: { code: string }) => p.code === "pro").available).toBe(false)
    const hook = await app.inject({
      method: "POST",
      url: "/api/v1/webhooks/payments/stripe",
      payload: "{}",
    })
    expect(hook.statusCode).toBe(404)
  })
})

describe("account deletion", () => {
  it("removes files, jobs, history, sessions, tokens and the account, and cancels billing", async () => {
    const { app, services, dir, stripe } = await withBilling()
    const headers = await account(app, "ada@example.com")
    const phone = await signInAgain(app, "ada@example.com")
    await verify(app, services, "ada@example.com")
    await app.inject({
      method: "POST",
      url: "/api/v1/billing/checkout",
      headers,
      payload: { planCode: "pro" },
    })
    const userId = (await app.inject({ url: "/api/v1/me", headers })).json().user.id
    const sub = stripe.subscribe("cus_1", userId)
    await sendWebhook(app, {
      id: "evt_paid",
      type: "invoice.paid",
      data: {
        object: {
          id: "in_1",
          customer: "cus_1",
          status: "paid",
          amount_paid: 900,
          currency: "usd",
        },
      },
    })
    await finishedJob(app, services, headers)
    // One more job left queued (not yet run), and an uploaded file not used by any job.
    const pending = await upload(app, headers, await pdf())
    await drain(services)
    await app.inject({
      method: "POST",
      url: "/api/v1/jobs",
      headers,
      payload: {
        toolId: "rotate-pdf",
        inputFileIds: [pending],
        options: {},
        idempotencyKey: key(),
      },
    })
    await upload(app, headers, await pdf())
    // Also request a reset link, so there's an outstanding token.
    await app.inject({
      method: "POST",
      url: "/api/v1/auth/forgot-password",
      headers: { origin: ORIGIN },
      payload: { email: "ada@example.com" },
    })
    expect((await storedObjects(dir)).length).toBe(4)

    const wrong = await app.inject({
      method: "DELETE",
      url: "/api/v1/me",
      headers,
      payload: { password: "not my password" },
    })
    expect(wrong.statusCode).toBe(401)

    const res = await app.inject({
      method: "DELETE",
      url: "/api/v1/me",
      headers,
      payload: { password: PASSWORD },
    })
    expect(res.statusCode, res.body).toBe(200)
    expect(String(res.headers["set-cookie"])).toMatch(/Max-Age=0/)

    // Billing stopped at the provider first.
    expect(sub.status).toBe("canceled")
    expect(stripe.state.customers.get("cus_1")?.deleted).toBe(true)

    // Every device is signed out, and the account is gone.
    for (const device of [headers, phone]) {
      expect((await app.inject({ url: "/api/v1/me", headers: device })).statusCode).toBe(401)
    }
    const store = services.store as MemoryStore
    expect(await store.getUser(userId)).toBeNull()
    expect([...store.sessions.values()].filter((s) => s.userId === userId)).toEqual([])
    expect([...store.authTokens.values()].filter((t) => t.userId === userId)).toEqual([])
    expect([...store.history.values()].filter((h) => h.userId === userId)).toEqual([])
    expect([...store.jobs.values()].filter((j) => j.userId === userId)).toEqual([])
    expect(
      [...store.files.values()].filter((f) => f.userId === userId && f.state !== "deleted"),
    ).toEqual([])
    expect(await storedObjects(dir)).toEqual([])
    // The queued job can no longer run.
    await drain(services)
    expect(await storedObjects(dir)).toEqual([])

    // Payment records stay for accounting; nothing else does.
    expect(await store.listPayments(userId)).toHaveLength(1)
    expect(store.audit.at(-1)!.action).toBe("account.deleted")
    expect(store.audit.at(-1)!.subject).not.toBe(userId)
    expect(outbox(services).at(-1)!.subject).toMatch(/deleted/)

    // The email can be used again.
    await account(app, "ada@example.com")
  })
})

describe("config", () => {
  it("refuses unsafe account and billing settings", () => {
    expect(() => loadConfig({ APP_ENV: "production", ACCOUNTS_ENABLED: "true" })).toThrow(
      /EMAIL_DRIVER=smtp/,
    )
    expect(() => loadConfig({ BILLING_PROVIDER: "stripe" })).toThrow(/STRIPE_SECRET_KEY/)
    expect(() => loadConfig({ EMAIL_DRIVER: "smtp" })).toThrow(/SMTP_URL/)
    expect(loadConfig({ APP_ENV: "test" }).ACCOUNTS_ENABLED).toBe(true)
  })
})
