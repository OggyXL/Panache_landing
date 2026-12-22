import { AppError, RETENTION, type CreateUploadRequest } from "@filemora/shared"
import { detectFormat, formatFromName } from "../../../../src/lib/files/detect"
import { safeFilename } from "../../../../src/lib/files/filename"
import { FORMATS } from "../../../../src/tools/formats"
import { objectKey, randomId } from "../ids"
import { log } from "../logger"
import type { FileRecord, SessionRecord } from "../store/types"
import { effectiveTool } from "../tools"
import type { Services } from "./context"
import { consumeQuota } from "./quota"
import { owns } from "./sessions"

/** Bytes read from the start of an upload to identify it. */
const SNIFF_BYTES = 64 * 1024

export function ownedFile(file: FileRecord | null, session: SessionRecord): FileRecord {
  // Another owner's file is reported as missing, so IDs can't be probed.
  if (!file || !owns(session, file)) throw new AppError("NOT_FOUND")
  if (file.state === "deleted") throw new AppError("GONE")
  return file
}

/**
 * Upload intent: check the tool, size, type and quota before any bytes are sent, then return
 * a short-lived signed URL for a server-generated storage key.
 */
export async function createUpload(
  services: Services,
  session: SessionRecord,
  request: CreateUploadRequest,
) {
  const existing = await services.store.findUpload(session.id, request.idempotencyKey)
  if (existing) {
    if (existing.state !== "uploading")
      throw new AppError("CONFLICT", "This upload has already been completed.")
    return signUpload(services, existing)
  }

  const tool = await effectiveTool(services, request.toolId)
  if (!tool) throw new AppError("VALIDATION_FAILED", "This tool can't process files on the server.")
  if (!tool.enabled) throw new AppError("TOOL_DISABLED")
  if (request.size > tool.limits.maxBytes) throw new AppError("LIMIT_EXCEEDED")
  const claimed = formatFromName(request.name)
  if (!claimed || !tool.inputs.includes(claimed)) throw new AppError("UNSUPPORTED_FORMAT")

  await consumeQuota(services, session, { jobs: 0, bytes: request.size })

  const id = randomId()
  const now = new Date()
  const file: FileRecord = {
    id,
    sessionId: session.id,
    ...(session.userId ? { userId: session.userId } : {}),
    kind: "input",
    toolId: tool.toolId,
    objectKey: objectKey("input", session.id, id),
    name: safeFilename(request.name),
    declaredMime: request.declaredMime,
    size: request.size,
    state: "uploading",
    uploadIdempotencyKey: request.idempotencyKey,
    createdAt: now,
    expiresAt: new Date(now.getTime() + RETENTION.abandonedUploadMs),
  }
  await services.store.insertFile(file)
  log.info("upload.created", { fileId: id, toolId: tool.toolId, size: request.size })
  return signUpload(services, file)
}

async function signUpload(services: Services, file: FileRecord) {
  const format = formatFromName(file.name)
  // The content type comes from the server's format table, never from the client.
  const contentType = format ? FORMATS[format].mimeTypes[0] : "application/octet-stream"
  const signed = await services.storage.createUploadUrl(
    file.objectKey,
    file.size,
    contentType,
    RETENTION.signedUrlSeconds,
  )
  return {
    fileId: file.id,
    uploadUrl: signed.url,
    method: "PUT" as const,
    headers: signed.headers,
    expiresAt: new Date(Date.now() + RETENTION.signedUrlSeconds * 1000).toISOString(),
  }
}

/** The browser has finished uploading: queue validation. Safe to call twice. */
export async function completeUpload(services: Services, session: SessionRecord, fileId: string) {
  const file = ownedFile(await services.store.getFile(fileId), session)
  if (file.state !== "uploading") return fileView(file)
  const stored = await services.storage.head(file.objectKey)
  if (!stored) throw new AppError("CONFLICT", "The upload hasn't arrived yet.")
  const updated = await services.store.updateFile(file.id, ["uploading"], { state: "validating" })
  if (updated) await services.queue.enqueue("validate", file.id)
  return fileView(updated ?? (await services.store.getFile(file.id))!)
}

export async function getFileStatus(services: Services, session: SessionRecord, fileId: string) {
  return fileView(ownedFile(await services.store.getFile(fileId), session))
}

export function fileView(file: FileRecord) {
  return {
    fileId: file.id,
    state: file.state,
    size: file.size,
    ...(file.errorCode
      ? { error: { code: file.errorCode, message: errorMessage(file.errorCode) } }
      : {}),
  }
}

function errorMessage(code: string) {
  return new AppError(code as never).message
}

/**
 * Validate an uploaded object: exact declared size, real format from its bytes (not its name
 * or MIME type), and a malware scan. Rejected files are deleted at once. Parser checks
 * (does the PDF open, does the image decode) happen in the worker, inside resource limits.
 * Throws a retryable AppError when the scanner or storage is unavailable.
 */
export async function validateUpload(
  services: Services,
  fileId: string,
): Promise<"ready" | "rejected" | "skipped"> {
  const file = await services.store.getFile(fileId)
  if (!file || file.state !== "validating") return "skipped"
  const tool = await effectiveTool(services, file.toolId)

  const reject = async (code: string) => {
    await services.storage.delete(file.objectKey).catch(() => {})
    await services.store.updateFile(file.id, ["validating"], { state: "rejected", errorCode: code })
    log.warn("upload.rejected", { fileId, toolId: file.toolId, code })
    return "rejected" as const
  }

  if (!tool || !tool.enabled) return reject("TOOL_DISABLED")
  let head
  try {
    head = await services.storage.head(file.objectKey)
  } catch {
    throw new AppError("STORAGE_UNAVAILABLE")
  }
  if (!head) return reject("INVALID_FILE")
  if (head.size !== file.size || head.size > tool.limits.maxBytes) return reject("LIMIT_EXCEEDED")
  if (head.size === 0) return reject("INVALID_FILE")

  const start = await services.storage.readRange(
    file.objectKey,
    0,
    Math.min(head.size, SNIFF_BYTES) - 1,
  )
  const format = detectFormat(start, file.name)
  if (!format || !tool.inputs.includes(format)) return reject("UNSUPPORTED_FORMAT")

  let scan
  try {
    scan = await services.scanner.scan(await services.storage.stream(file.objectKey))
  } catch {
    throw new AppError("SCANNER_UNAVAILABLE")
  }
  if (!scan.clean) {
    log.warn("upload.malware", { fileId, signature: scan.signature })
    return reject("MALWARE_DETECTED")
  }

  await services.store.updateFile(file.id, ["validating"], {
    state: "ready",
    detectedFormat: format,
  })
  log.info("upload.ready", { fileId, toolId: file.toolId, format })
  return "ready"
}
