import { AppError, PLANS, RETENTION } from "@filemora/shared"
import { randomId } from "../ids"
import { log } from "../logger"
import type { HistoryCursor, JobRecord, SessionRecord } from "../store/types"
import type { Services } from "./context"

/** Accounts only: anonymous callers have no history. */
export function requireUser(session: SessionRecord): string {
  if (!session.userId) throw new AppError("SIGN_IN_REQUIRED")
  return session.userId
}

/**
 * Write the history entry for a finished job: tool, outcome, sizes and timing only. Never
 * file names, options or contents. Skipped for anonymous jobs and when the account opted out.
 */
export async function recordHistory(services: Services, job: JobRecord) {
  if (!job.userId) return
  if (job.status !== "succeeded" && job.status !== "failed" && job.status !== "cancelled") return
  try {
    const user = await services.store.getUser(job.userId)
    if (!user || !user.preferences.keepHistory) return
    const sizes = async (ids: string[]) => {
      let total = 0
      for (const id of ids) total += (await services.store.getFile(id))?.size ?? 0
      return total
    }
    const now = new Date()
    await services.store.saveHistory({
      id: randomId(),
      userId: job.userId,
      jobId: job.id,
      toolId: job.toolId,
      status: job.status,
      fileCount: job.inputFileIds.length,
      inputBytes: await sizes(job.inputFileIds),
      outputBytes: await sizes(job.outputFileIds),
      ...(job.startedAt && job.completedAt
        ? { durationMs: job.completedAt.getTime() - job.startedAt.getTime() }
        : {}),
      createdAt: job.createdAt,
      expiresAt: new Date(now.getTime() + PLANS[user.plan].historyDays * 24 * 3600 * 1000),
    })
  } catch (error) {
    // History is a convenience: never fail a job because of it.
    log.warn("history.write_failed", { jobId: job.id, error: String(error).slice(0, 200) })
  }
}

const encodeCursor = (c: HistoryCursor) =>
  Buffer.from(`${c.createdAt.getTime()}.${c.id}`).toString("base64url")

function decodeCursor(cursor: string | undefined): HistoryCursor | null {
  if (!cursor) return null
  const [time, ...id] = Buffer.from(cursor, "base64url").toString("utf8").split(".")
  const createdAt = new Date(Number(time))
  if (Number.isNaN(createdAt.getTime()) || !id.length) throw new AppError("VALIDATION_FAILED")
  return { createdAt, id: id.join(".") }
}

export async function listHistory(
  services: Services,
  session: SessionRecord,
  query: { cursor?: string; limit: number },
) {
  const userId = requireUser(session)
  const page = await services.store.listHistory(userId, decodeCursor(query.cursor), query.limit + 1)
  const items = page.slice(0, query.limit)
  const last = items.at(-1)
  return {
    items: items.map((h) => ({
      id: h.id,
      toolId: h.toolId,
      status: h.status,
      fileCount: h.fileCount,
      inputBytes: h.inputBytes,
      outputBytes: h.outputBytes,
      ...(h.durationMs !== undefined ? { durationMs: h.durationMs } : {}),
      createdAt: h.createdAt.toISOString(),
    })),
    ...(page.length > query.limit && last ? { nextCursor: encodeCursor(last) } : {}),
  }
}

/**
 * Stop the account's unfinished jobs and delete every stored file it owns: bytes first, then
 * the record. Used by "Clear history" and by account deletion.
 */
export async function purgeUserFiles(services: Services, userId: string) {
  const { store, storage } = services
  let jobsCancelled = 0
  let filesDeleted = 0
  for (;;) {
    const jobs = await store.listUserJobs(userId, 200)
    if (!jobs.length) break
    for (const job of jobs) {
      // Cancelling wins over a worker finishing: its compare-and-set to "succeeded" then fails,
      // and it removes what it stored.
      const cancelled = await store.updateJob(job.id, ["created", "queued", "processing"], {
        status: "cancelled",
        completedAt: new Date(),
        expiresAt: new Date(Date.now() + RETENTION.failedMs),
      })
      if (cancelled) jobsCancelled++
    }
  }
  for (;;) {
    const files = await store.listUserFiles(userId, 200)
    if (!files.length) break
    for (const file of files) {
      await storage.delete(file.objectKey)
      await store.updateFile(file.id, ["uploading", "validating", "ready", "rejected"], {
        state: "deleted",
        expiresAt: new Date(),
      })
      filesDeleted++
    }
  }
  return { jobsCancelled, filesDeleted }
}

/** "Clear history": the entries, and every file still stored for the account. */
export async function clearHistory(services: Services, session: SessionRecord) {
  const userId = requireUser(session)
  const purged = await purgeUserFiles(services, userId)
  const entries = await services.store.deleteHistory(userId)
  log.info("history.cleared", { entries, files: purged.filesDeleted })
  return { entries, ...purged }
}
