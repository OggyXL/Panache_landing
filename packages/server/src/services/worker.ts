import { mkdir, mkdtemp, rm, stat } from "node:fs/promises"
import path from "node:path"
import { AppError, RETENTION, isAppError } from "@filemora/shared"
import { objectKey, randomId } from "../ids"
import { log } from "../logger"
import type { Lease, QueueName } from "../queue/types"
import type { FileRecord } from "../store/types"
import { effectiveTool } from "../tools"
import type { Services } from "./context"
import { recordHistory } from "./history"
import { runInline, runIsolated, type Processor } from "./processor"
import { validateUpload } from "./uploads"

export type JobRunner = { processor: Processor; threadEntry?: URL }

const backoff = (attempt: number) =>
  Math.min(60_000, 2 ** attempt * 1000) + Math.floor(Math.random() * 1000)

/** Process one leased job end to end. Always removes its scratch directory. */
export async function handleJob(services: Services, lease: Lease, runner: JobRunner) {
  const { store, storage, config } = services
  const job = await store.getJob(lease.jobId)
  if (!job || job.status !== "queued") return lease.ack() // cancelled, finished or unknown

  const started = await store.updateJob(job.id, ["queued"], {
    status: "processing",
    startedAt: new Date(),
    attempts: job.attempts + 1,
    progress: 0,
  })
  if (!started) return lease.ack()

  const tool = await effectiveTool(services, job.toolId)
  await mkdir(config.WORKER_SCRATCH_DIR, { recursive: true })
  const workDir = await mkdtemp(
    path.join(config.WORKER_SCRATCH_DIR, `${job.id}-${started.attempts}-`),
  )
  const startedAt = Date.now()
  const uploaded: string[] = []
  const outputIds: string[] = []

  try {
    if (!tool || !tool.enabled) throw new AppError("TOOL_DISABLED")
    const inDir = path.join(workDir, "in")
    const outDir = path.join(workDir, "out")
    await mkdir(inDir)
    await mkdir(outDir)

    const inputs = []
    for (const [i, fileId] of job.inputFileIds.entries()) {
      const file = await store.getFile(fileId)
      if (!file || file.state !== "ready") throw new AppError("GONE")
      const target = path.join(inDir, `${i}`)
      try {
        await storage.downloadToFile(file.objectKey, target)
      } catch {
        throw new AppError("STORAGE_UNAVAILABLE")
      }
      inputs.push({ path: target, name: file.name, format: file.detectedFormat ?? "" })
    }

    const input = {
      toolId: job.toolId,
      options: job.options,
      inputs,
      outDir,
      limits: tool.limits,
      timeoutMs: config.JOB_TIMEOUT_MS,
    }
    const result =
      config.WORKER_ISOLATION === "thread" && runner.threadEntry
        ? await runIsolated(runner.threadEntry, input, {
            timeoutMs: config.JOB_TIMEOUT_MS,
            memoryMb: config.JOB_MEMORY_MB,
          })
        : await runInline(runner.processor, input, config.JOB_TIMEOUT_MS)

    const now = new Date()
    const expiresAt = new Date(now.getTime() + RETENTION.succeededMs)
    for (const output of result.outputs) {
      if (!path.resolve(output.path).startsWith(path.resolve(outDir) + path.sep))
        throw new AppError("OUTPUT_INVALID")
      const id = randomId()
      const key = objectKey("output", job.sessionId, id)
      await storage.uploadFromFile(key, output.path, output.contentType)
      uploaded.push(key)
      const { size } = await stat(output.path)
      const record: FileRecord = {
        id,
        sessionId: job.sessionId,
        ...(job.userId ? { userId: job.userId } : {}),
        kind: "output",
        toolId: job.toolId,
        jobId: job.id,
        objectKey: key,
        name: output.name,
        detectedFormat: output.format,
        size,
        state: "ready",
        createdAt: now,
        expiresAt,
      }
      await store.insertFile(record)
      outputIds.push(id)
    }

    // Only a job still processing can succeed: a cancel in the meantime wins.
    const done = await store.updateJob(job.id, ["processing"], {
      status: "succeeded",
      outputFileIds: outputIds,
      progress: 1,
      completedAt: now,
      expiresAt,
    })
    if (!done) throw new AppError("CONFLICT", "Job was cancelled")
    for (const fileId of job.inputFileIds) {
      await store.updateFile(fileId, ["ready"], { expiresAt })
    }
    await recordHistory(services, done)
    log.info("job.succeeded", {
      jobId: job.id,
      toolId: job.toolId,
      ms: Date.now() - startedAt,
      outputs: outputIds.length,
    })
    await lease.ack()
  } catch (error) {
    // Remove anything this attempt stored: the bytes and their records.
    for (const key of uploaded) await storage.delete(key).catch(() => {})
    for (const id of outputIds) {
      await store
        .updateFile(id, ["ready"], { state: "deleted", expiresAt: new Date() })
        .catch(() => null)
    }
    const code = isAppError(error) ? error.code : "PROCESSOR_FAILED"
    const retryable = isAppError(error) ? error.retryable : false
    log.warn("job.attempt_failed", {
      jobId: job.id,
      toolId: job.toolId,
      code,
      attempt: started.attempts,
      ms: Date.now() - startedAt,
    })

    if (code === "CONFLICT") return lease.ack()
    if (retryable && started.attempts < config.JOB_MAX_ATTEMPTS) {
      const requeued = await store.updateJob(job.id, ["processing"], { status: "queued" })
      if (requeued) return lease.retry(backoff(started.attempts))
      return lease.ack()
    }
    const failed = await store.updateJob(job.id, ["processing"], {
      status: "failed",
      errorCode: code,
      completedAt: new Date(),
      expiresAt: new Date(Date.now() + RETENTION.failedMs),
    })
    if (failed) await recordHistory(services, failed)
    if (retryable) await lease.deadLetter(code)
    else await lease.ack()
  } finally {
    await rm(workDir, { recursive: true, force: true })
  }
}

/** Validate one uploaded file. Scanner or storage outages are retried, then dead-lettered. */
export async function handleValidation(services: Services, lease: Lease) {
  try {
    await validateUpload(services, lease.jobId)
    await lease.ack()
  } catch (error) {
    const code = isAppError(error) ? error.code : "INTERNAL"
    if (lease.attempt < services.config.JOB_MAX_ATTEMPTS) return lease.retry(backoff(lease.attempt))
    await services.store.updateFile(lease.jobId, ["validating"], {
      state: "rejected",
      errorCode: code,
    })
    await lease.deadLetter(code)
  }
}

export type WorkerHandle = { stop(): Promise<void> }

/**
 * Poll the given queues and process messages, `concurrency` at a time. Stops cleanly: in-flight
 * jobs finish before `stop()` resolves.
 */
export function startWorker(
  services: Services,
  queues: QueueName[],
  runner: JobRunner,
  { pollMs = 500 }: { pollMs?: number } = {},
): WorkerHandle {
  let running = true
  const leaseMs = services.config.JOB_TIMEOUT_MS + 60_000
  const loops = Array.from({ length: services.config.WORKER_CONCURRENCY }, async () => {
    let next = 0
    while (running) {
      let worked = false
      for (let i = 0; i < queues.length && running; i++) {
        const queue = queues[(next + i) % queues.length]
        const lease = await services.queue.lease(queue, leaseMs).catch(() => null)
        if (!lease) continue
        worked = true
        next = (next + i + 1) % queues.length
        try {
          if (queue === "validate") await handleValidation(services, lease)
          else await handleJob(services, lease, runner)
        } catch (error) {
          log.error("worker.unexpected", {
            queue,
            jobId: lease.jobId,
            error: String(error).slice(0, 200),
          })
        }
        break
      }
      if (!worked) await new Promise((r) => setTimeout(r, pollMs))
    }
  })
  return {
    async stop() {
      running = false
      await Promise.all(loops)
    },
  }
}
