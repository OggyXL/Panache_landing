import { randomBytes } from "node:crypto"
import { afterAll, describe, expect, it } from "vitest"
import { MemoryStore, type MetadataStore } from "@filemora/server"
import { MongoStore } from "../../packages/server/src/store/mongo"

/**
 * The atomic operations every metadata store must get right under concurrency. Always runs on
 * the in-memory store; set TEST_DATABASE_URL (a disposable MongoDB) to run it on MongoDB too.
 */
const mongoUrl = process.env.TEST_DATABASE_URL
const stores: [string, () => Promise<MetadataStore>][] = [["memory", async () => new MemoryStore()]]
const opened: MongoStore[] = []
if (mongoUrl) {
  stores.push([
    "mongodb",
    async () => {
      const store = new MongoStore(mongoUrl, `filemora_test_${randomBytes(4).toString("hex")}`)
      await store.init()
      opened.push(store)
      return store
    },
  ])
}
afterAll(async () => {
  for (const store of opened) {
    await store.database.dropDatabase()
    await store.close()
  }
})

const id = () => randomBytes(18).toString("base64url")

describe.each(stores)("%s store", (_name, open) => {
  it("tryAddUsage never overshoots under concurrency", async () => {
    const store = await open()
    const results = await Promise.all(
      Array.from({ length: 100 }, () =>
        store.tryAddUsage("subject", "2026-01-01", { jobs: 1, bytes: 5 }, { jobs: 30, bytes: 1e9 }),
      ),
    )
    expect(results.filter(Boolean)).toHaveLength(30)
    expect(await store.getUsage("subject", "2026-01-01")).toEqual({ jobs: 30, bytes: 150 })
  })

  it("claimFile lets exactly one job take a file", async () => {
    const store = await open()
    const fileId = id()
    const now = new Date()
    await store.insertFile({
      id: fileId,
      sessionId: "s",
      kind: "input",
      toolId: "rotate-pdf",
      objectKey: `input/x/${fileId}`,
      name: "a.pdf",
      size: 1,
      state: "ready",
      createdAt: now,
      expiresAt: new Date(now.getTime() + 3600_000),
    })
    const claims = await Promise.all(
      Array.from({ length: 20 }, (_, i) => store.claimFile(fileId, `job-${i}`, now)),
    )
    expect(claims.filter(Boolean)).toHaveLength(1)
    const winner = `job-${claims.indexOf(true)}`
    await store.releaseFile(fileId, "someone-else")
    expect((await store.getFile(fileId))?.jobId).toBe(winner)
    await store.releaseFile(fileId, winner)
    expect((await store.getFile(fileId))?.jobId).toBeUndefined()
  })

  it("consumeAuthToken works once, even when raced", async () => {
    const store = await open()
    const tokenHash = id()
    await store.insertAuthToken({
      id: id(),
      userId: "u",
      purpose: "reset-password",
      tokenHash,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    })
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        store.consumeAuthToken(tokenHash, "reset-password", new Date()),
      ),
    )
    expect(results.filter(Boolean)).toHaveLength(1)
    expect(await store.consumeAuthToken(tokenHash, "verify-email", new Date())).toBeNull()
  })

  it("rejects duplicate emails", async () => {
    const store = await open()
    const user = (userId: string) => ({
      id: userId,
      email: "same@example.com",
      passwordHash: "x",
      plan: "free" as const,
      preferences: { keepHistory: true },
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    const results = await Promise.allSettled([
      store.insertUser(user(id())),
      store.insertUser(user(id())),
    ])
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { name: "DuplicateError" },
    })
  })

  it("claims each webhook event once", async () => {
    const store = await open()
    const event = `stripe:${id()}`
    const claims = await Promise.all(
      Array.from({ length: 5 }, () => store.claimWebhookEvent(event, "invoice.paid", new Date())),
    )
    expect(claims.filter((c) => c === "new")).toHaveLength(1)
    expect(claims.filter((c) => c === "pending")).toHaveLength(4)
    await store.markWebhookProcessed(event, new Date())
    expect(await store.claimWebhookEvent(event, "invoice.paid", new Date())).toBe("processed")
  })

  it("pages history newest first without gaps or repeats", async () => {
    const store = await open()
    const userId = id()
    const base = Date.now()
    for (let i = 0; i < 7; i++) {
      await store.saveHistory({
        id: `h${i}`,
        userId,
        jobId: id(),
        toolId: "rotate-pdf",
        status: "succeeded",
        fileCount: 1,
        inputBytes: 1,
        outputBytes: 1,
        // Two entries share a timestamp, to exercise the tie-break.
        createdAt: new Date(base - (i === 4 ? 3 : i) * 1000),
        expiresAt: new Date(base + 3600_000),
      })
    }
    const seen: string[] = []
    let cursor = null
    for (;;) {
      const page = await store.listHistory(userId, cursor, 3)
      seen.push(...page.map((h) => h.id))
      if (page.length < 3) break
      cursor = { createdAt: page.at(-1)!.createdAt, id: page.at(-1)!.id }
    }
    expect(seen).toHaveLength(7)
    expect(new Set(seen).size).toBe(7)
    expect(await store.deleteHistory(userId)).toBe(7)
  })
})
