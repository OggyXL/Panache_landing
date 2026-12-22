/**
 * Job and file lifecycles (docs/file-platform/03-architecture.md, "Processing states").
 * Every status change goes through `canTransition`, and stores apply it as a compare-and-set
 * update, so two processes can never move the same job in conflicting directions.
 */

export const JOB_STATUSES = [
  "created",
  "queued",
  "processing",
  "succeeded",
  "failed",
  "cancelled",
  "expired",
  "deleted",
] as const
export type JobStatus = (typeof JOB_STATUSES)[number]

const JOB_TRANSITIONS: Record<JobStatus, readonly JobStatus[]> = {
  created: ["queued", "cancelled", "failed"],
  queued: ["processing", "cancelled", "failed"],
  // processing → queued: a transient failure or an expired lease, retried in a new attempt.
  processing: ["succeeded", "failed", "cancelled", "queued"],
  succeeded: ["expired", "deleted"],
  failed: ["expired", "deleted"],
  cancelled: ["expired", "deleted"],
  expired: ["deleted"],
  deleted: [],
}

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return JOB_TRANSITIONS[from].includes(to)
}

export const TERMINAL_JOB_STATUSES: readonly JobStatus[] = ["succeeded", "failed", "cancelled"]
export const isTerminal = (status: JobStatus) => TERMINAL_JOB_STATUSES.includes(status)

/** Uploaded file lifecycle: the bytes go straight to storage, then are validated. */
export const FILE_STATES = ["uploading", "validating", "ready", "rejected", "deleted"] as const
export type FileState = (typeof FILE_STATES)[number]

const FILE_TRANSITIONS: Record<FileState, readonly FileState[]> = {
  uploading: ["validating", "deleted"],
  validating: ["ready", "rejected", "deleted"],
  ready: ["deleted"],
  rejected: ["deleted"],
  deleted: [],
}

export function canTransitionFile(from: FileState, to: FileState): boolean {
  return FILE_TRANSITIONS[from].includes(to)
}

/** Retention targets (docs/file-platform/08-security-performance.md, "Privacy and deletion"). */
export const RETENTION = {
  /** Files of successful jobs are deleted this long after completion. */
  succeededMs: 24 * 60 * 60 * 1000,
  /** Failed and cancelled jobs are cleaned up sooner. */
  failedMs: 60 * 60 * 1000,
  /** Uploads never completed or never used in a job. */
  abandonedUploadMs: 60 * 60 * 1000,
  /** Anonymous sessions. */
  sessionMs: 24 * 60 * 60 * 1000,
  /** Signed upload and download URLs. */
  signedUrlSeconds: 15 * 60,
} as const
