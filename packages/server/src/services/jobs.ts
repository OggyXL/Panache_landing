import { AppError, RETENTION, isTerminal, type CreateJobRequest } from "@filemora/shared"
import { FORMATS } from "../../../../src/tools/formats"
import { randomId } from "../ids"
import { log } from "../logger"
import type { FileRecord, JobRecord, SessionRecord } from "../store/types"
import { effectiveTool } from "../tools"
import type { Services } from "./context"
import { consumeQuota } from "./quota"
import { fileView, ownedFile } from "./uploads"

function ownedJob(job: JobRecord | null, session: SessionRecord): JobRecord {
  if (!job || job.sessionId !== session.id) throw new AppError("NOT_FOUND")
  if (job.status === "expired" || job.status === "deleted") throw new AppError("GONE")
  return job
}

/** Create a job from validated uploads. Repeating the idempotency key returns the same job. */
export async function createJob(
  services: Services,
  session: SessionRecord,
  request: CreateJobRequest,
) {
  const existing = await services.store.findJob(session.id, request.idempotencyKey)
  if (existing) return jobView(services, existing)

  const tool = await effectiveTool(services.store, request.toolId)
  if (!tool) throw new AppError("VALIDATION_FAILED", "This tool can't process files on the server.")
  if (!tool.enabled) throw new AppError("TOOL_DISABLED")

  const ids = [...new Set(request.inputFileIds)]
  if (ids.length !== request.inputFileIds.length)
    throw new AppError("VALIDATION_FAILED", "A file was listed twice.")
  if (ids.length > tool.limits.maxFiles)
    throw new AppError("LIMIT_EXCEEDED", `This tool takes up to ${tool.limits.maxFiles} files.`)

  const files: FileRecord[] = []
  for (const id of ids) {
    const file = ownedFile(await services.store.getFile(id), session)
    if (file.kind !== "input" || file.toolId !== tool.toolId)
      throw new AppError("VALIDATION_FAILED", "A file was uploaded for a different tool.")
    if (file.jobId) throw new AppError("CONFLICT", "A file is already used by another job.")
    if (file.state === "validating" || file.state === "uploading")
      throw new AppError("CONFLICT", "A file is still being checked.")
    if (file.state === "rejected") throw new AppError((file.errorCode as never) ?? "INVALID_FILE")
    files.push(file)
  }

  const options = tool.schema.safeParse(request.options)
  if (!options.success)
    throw new AppError("VALIDATION_FAILED", "Those options aren't valid for this tool.")

  await consumeQuota(services, session.id, { jobs: 1, bytes: 0 })

  const now = new Date()
  const job: JobRecord = {
    id: randomId(),
    sessionId: session.id,
    toolId: tool.toolId,
    inputFileIds: ids,
    outputFileIds: [],
    options: options.data as Record<string, unknown>,
    status: "queued",
    idempotencyKey: request.idempotencyKey,
    attempts: 0,
    createdAt: now,
    queuedAt: now,
  }
  try {
    await services.store.insertJob(job)
  } catch (error) {
    // Two identical requests raced: the unique index kept one; return it.
    const raced = await services.store.findJob(session.id, request.idempotencyKey)
    if (raced) return jobView(services, raced)
    throw error
  }
  // Inputs now live as long as the job: until its results expire.
  const keepUntil = new Date(
    now.getTime() +
      RETENTION.succeededMs +
      services.config.JOB_TIMEOUT_MS * services.config.JOB_MAX_ATTEMPTS,
  )
  for (const file of files) {
    await services.store.updateFile(file.id, ["ready"], { jobId: job.id, expiresAt: keepUntil })
  }
  await services.queue.enqueue(tool.queue, job.id)
  log.info("job.queued", { jobId: job.id, toolId: tool.toolId, files: files.length })
  return jobView(services, job)
}

export async function jobView(services: Services, job: JobRecord) {
  const view: Record<string, unknown> = {
    jobId: job.id,
    toolId: job.toolId,
    status: job.status,
  }
  if (job.progress !== undefined) view.progress = job.progress
  if (job.errorCode)
    view.error = { code: job.errorCode, message: new AppError(job.errorCode as never).message }
  if (job.expiresAt) view.expiresAt = job.expiresAt.toISOString()
  if (job.status === "succeeded") {
    const files = await Promise.all(job.outputFileIds.map((id) => services.store.getFile(id)))
    view.result = {
      files: files
        .filter((f): f is FileRecord => Boolean(f && f.state === "ready"))
        .map((f) => ({ fileId: f.id, name: f.name, size: f.size })),
    }
  }
  return view
}

export async function getJob(services: Services, session: SessionRecord, jobId: string) {
  return jobView(services, ownedJob(await services.store.getJob(jobId), session))
}

export async function cancelJob(services: Services, session: SessionRecord, jobId: string) {
  const job = ownedJob(await services.store.getJob(jobId), session)
  if (isTerminal(job.status)) throw new AppError("CONFLICT", "This job has already finished.")
  const updated = await services.store.updateJob(job.id, ["created", "queued", "processing"], {
    status: "cancelled",
    completedAt: new Date(),
    expiresAt: new Date(Date.now() + RETENTION.failedMs),
  })
  if (!updated) throw new AppError("CONFLICT", "This job has already finished.")
  log.info("job.cancelled", { jobId })
  return jobView(services, updated)
}

/** Mint a short-lived download URL for one output of a successful job. */
export async function createDownload(
  services: Services,
  session: SessionRecord,
  jobId: string,
  fileId: string,
) {
  const job = ownedJob(await services.store.getJob(jobId), session)
  if (job.status !== "succeeded") throw new AppError("CONFLICT", "This job has no result yet.")
  if (!job.outputFileIds.includes(fileId)) throw new AppError("NOT_FOUND")
  const file = ownedFile(await services.store.getFile(fileId), session)
  if (file.state !== "ready" || file.expiresAt <= new Date()) throw new AppError("GONE")
  const format = file.detectedFormat as keyof typeof FORMATS | undefined
  const contentType =
    format && FORMATS[format] ? FORMATS[format].mimeTypes[0] : contentTypeFor(file.name)
  const url = await services.storage.createDownloadUrl(
    file.objectKey,
    file.name,
    contentType,
    5 * 60,
  )
  return { url, expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(), fileName: file.name }
}

function contentTypeFor(name: string) {
  const ext = name.slice(name.lastIndexOf(".")).toLowerCase()
  return (
    {
      ".avif": "image/avif",
      ".tif": "image/tiff",
      ".tiff": "image/tiff",
      ".zip": "application/zip",
    }[ext] ?? "application/octet-stream"
  )
}

/** Delete one file now: its bytes, then its record. */
export async function deleteFile(services: Services, session: SessionRecord, fileId: string) {
  const file = ownedFile(await services.store.getFile(fileId), session)
  await services.storage.delete(file.objectKey)
  await services.store.updateFile(file.id, ["uploading", "validating", "ready", "rejected"], {
    state: "deleted",
    expiresAt: new Date(),
  })
  log.info("file.deleted", { fileId, by: "user" })
  return { deleted: true, file: fileView({ ...file, state: "deleted" }) }
}
