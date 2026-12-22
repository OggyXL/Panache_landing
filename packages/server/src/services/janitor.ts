import { log } from "../logger"
import { SERVER_TOOLS } from "../tools"
import { reconcileBilling } from "./billing"
import type { Services } from "./context"
import { recordHistory } from "./history"

/** Objects older than this with no live record are orphans (interrupted uploads, crashes). */
const ORPHAN_AGE_MS = 48 * 60 * 60 * 1000
const BATCH = 200

export type JanitorReport = {
  jobsExpired: number
  filesDeleted: number
  jobsRequeued: number
  jobsFailed: number
  orphansDeleted: number
  sessionsDeleted: number
  historyExpired: number
  billingChecked: number
  billingFailed: number
}

/**
 * Scheduled deletion (docs/file-platform/08-security-performance.md): expire finished jobs and
 * their files, delete abandoned or rejected uploads, recover jobs from crashed workers, and
 * remove stored objects with no record. The bucket lifecycle rule is only a backstop.
 */
export async function runJanitor(services: Services, now = new Date()): Promise<JanitorReport> {
  const { store, storage, queue, config } = services
  const report: JanitorReport = {
    jobsExpired: 0,
    filesDeleted: 0,
    jobsRequeued: 0,
    jobsFailed: 0,
    orphansDeleted: 0,
    sessionsDeleted: 0,
    historyExpired: 0,
    billingChecked: 0,
    billingFailed: 0,
  }

  // 1. Finished jobs past retention: delete every file, then mark the job expired.
  for (const job of await store.listJobsToExpire(now, BATCH)) {
    for (const fileId of [...job.inputFileIds, ...job.outputFileIds]) {
      const file = await store.getFile(fileId)
      if (!file || file.state === "deleted") continue
      await storage.delete(file.objectKey)
      await store.updateFile(file.id, ["uploading", "validating", "ready", "rejected"], {
        state: "deleted",
      })
      report.filesDeleted++
    }
    if (
      await store.updateJob(job.id, ["succeeded", "failed", "cancelled"], {
        status: "expired",
        cleanedAt: now,
      })
    ) {
      report.jobsExpired++
    }
  }

  // 2. Files past their own expiry: abandoned uploads, unused or rejected files.
  for (const file of await store.listFilesToDelete(now, BATCH)) {
    if (file.jobId) {
      const job = await store.getJob(file.jobId)
      // Never delete inputs of a job that is still running.
      if (job && (job.status === "queued" || job.status === "processing")) continue
    }
    await storage.delete(file.objectKey)
    if (
      await store.updateFile(file.id, ["uploading", "validating", "ready", "rejected"], {
        state: "deleted",
      })
    ) {
      report.filesDeleted++
    }
  }

  // 3. Jobs stuck in processing (the worker died): requeue once more, or fail.
  const stuckBefore = new Date(now.getTime() - config.JOB_TIMEOUT_MS * 2)
  for (const job of await store.listStuckJobs(stuckBefore, BATCH)) {
    if (job.attempts < config.JOB_MAX_ATTEMPTS) {
      if (await store.updateJob(job.id, ["processing"], { status: "queued" })) {
        const tool = SERVER_TOOLS.find((t) => t.toolId === job.toolId)
        await queue.enqueue(tool?.queue ?? "pdf", job.id)
        report.jobsRequeued++
      }
    } else {
      const failed = await store.updateJob(job.id, ["processing"], {
        status: "failed",
        errorCode: "PROCESSOR_TIMEOUT",
        completedAt: now,
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      })
      if (failed) {
        report.jobsFailed++
        await recordHistory(services, failed)
      }
    }
  }

  // 4. Reconcile storage: objects nobody references any more.
  const before = new Date(now.getTime() - ORPHAN_AGE_MS)
  for (const prefix of ["input/", "output/"]) {
    for (const key of await storage.listOlderThan(prefix, before, BATCH)) {
      if (!(await store.hasObjectKey(key))) {
        await storage.delete(key)
        report.orphansDeleted++
      }
    }
  }

  report.sessionsDeleted = await store.deleteExpiredSessions(now)
  // MongoDB's TTL index does this too; the explicit pass also covers the in-memory store.
  report.historyExpired = await store.deleteExpiredHistory(now)

  // 5. Billing: re-read paying customers from the provider, so a missed webhook self-heals.
  try {
    const billing = await reconcileBilling(services, now)
    report.billingChecked = billing.checked
    report.billingFailed = billing.failed
  } catch (error) {
    log.warn("janitor.billing_failed", { error: String(error).slice(0, 200) })
  }
  log.info("janitor.run", report)
  return report
}
