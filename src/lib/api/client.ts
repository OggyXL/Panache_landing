import type {
  CreateUploadResponse,
  DownloadResponse,
  FileStatusResponse,
  JobResponse,
} from "@filemora/shared"
import { isSignedIn, setSignedIn } from "./account"
import { API_URL, ApiError } from "./client-core"

/**
 * Browser client for the processing API (Phase 4). Used only for files too large for the
 * browser; small files never leave the device. Off unless NEXT_PUBLIC_API_URL is set.
 */
export { API_URL, ApiError, serverProcessingAvailable } from "./client-core"

const SESSION_KEY = "filemora-session"
let sessionPromise: Promise<string> | null = null

async function newSession(): Promise<string> {
  const res = await fetch(`${API_URL}/api/v1/sessions`, { method: "POST" })
  if (!res.ok)
    throw new ApiError("UNAVAILABLE", "The processing service isn't available right now.")
  const { token } = (await res.json()) as { token: string }
  sessionStorage.setItem(SESSION_KEY, token)
  return token
}

/** Anonymous session for this tab; a new one is made when it expires. */
function session(): Promise<string> {
  const stored = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(SESSION_KEY) : null
  if (stored) return Promise.resolve(stored)
  sessionPromise ??= newSession().finally(() => (sessionPromise = null))
  return sessionPromise
}

async function call<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  // Signed in: the account's HttpOnly cookie, so the work shows up on every device and in
  // history. Otherwise an anonymous session for this tab.
  const account = isSignedIn()
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    ...init,
    ...(account ? { credentials: "include" as const } : {}),
    headers: {
      "Content-Type": "application/json",
      ...(account ? {} : { Authorization: `Bearer ${await session()}` }),
      ...init.headers,
    },
  })
  if (res.status === 401 && !retried) {
    // An expired account session falls back to anonymous use rather than failing.
    if (account) setSignedIn(false)
    else sessionStorage.removeItem(SESSION_KEY)
    return call(path, init, true)
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    const error = (body as { error?: { code: string; message: string } } | null)?.error
    throw new ApiError(
      error?.code ?? "UNAVAILABLE",
      error?.message ?? "The processing service isn't available right now.",
    )
  }
  return body as T
}

const key = () => crypto.getRandomValues(new Uint32Array(4)).join("-")
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** PUT the bytes to the signed URL, reporting progress (fetch can't report upload progress). */
function put(
  url: string,
  headers: Record<string, string>,
  file: File,
  onProgress: (loaded: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", url)
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value)
    xhr.upload.onprogress = (event) => onProgress(event.loaded)
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new ApiError("UPLOAD_FAILED", "The upload failed. Try again."))
    xhr.onerror = () =>
      reject(
        new ApiError("UPLOAD_FAILED", "The upload failed. Check your connection and try again."),
      )
    xhr.send(file)
  })
}

/** Upload one file and wait until the server has checked it. Returns its file ID. */
export async function uploadFile(
  toolId: string,
  file: File,
  onProgress: (loaded: number) => void,
): Promise<string> {
  const intent = await call<CreateUploadResponse>("/uploads", {
    method: "POST",
    body: JSON.stringify({
      toolId,
      name: file.name,
      size: file.size,
      declaredMime: file.type || undefined,
      idempotencyKey: key(),
    }),
  })
  await put(intent.uploadUrl, intent.headers, file, onProgress)
  await call(`/uploads/${intent.fileId}/complete`, { method: "POST" })
  for (let i = 0; i < 600; i++) {
    const status = await call<FileStatusResponse>(`/files/${intent.fileId}`)
    if (status.state === "ready") return intent.fileId
    if (status.state === "rejected" || status.state === "deleted") {
      throw new ApiError(
        status.error?.code ?? "INVALID_FILE",
        `${file.name}: ${status.error?.message ?? "The file was rejected."}`,
      )
    }
    await wait(Math.min(2000, 300 + i * 100))
  }
  throw new ApiError("TIMEOUT", "Checking the file took too long. Try again.")
}

/** Start a job and wait for it to finish. */
export async function runJob(
  toolId: string,
  inputFileIds: string[],
  options: unknown,
  onStatus: (status: JobResponse["status"]) => void,
): Promise<JobResponse> {
  let job = await call<JobResponse>("/jobs", {
    method: "POST",
    body: JSON.stringify({ toolId, inputFileIds, options, idempotencyKey: key() }),
  })
  for (let i = 0; job.status === "queued" || job.status === "processing"; i++) {
    onStatus(job.status)
    await wait(Math.min(3000, 500 + i * 200))
    job = await call<JobResponse>(`/jobs/${job.jobId}`)
  }
  if (job.status !== "succeeded") {
    throw new ApiError(
      job.error?.code ?? "PROCESSOR_FAILED",
      job.error?.message ?? "Processing failed.",
    )
  }
  return job
}

/** A short-lived link that downloads one result. */
export function downloadLink(jobId: string, fileId: string) {
  return call<DownloadResponse>(`/jobs/${jobId}/download`, {
    method: "POST",
    body: JSON.stringify({ fileId }),
  })
}

/** Delete files from the server now instead of waiting for automatic deletion. */
export async function deleteFiles(fileIds: string[]) {
  await Promise.allSettled(fileIds.map((id) => call(`/files/${id}`, { method: "DELETE" })))
}
