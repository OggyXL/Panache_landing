import type { FileState, JobStatus } from "@filemora/shared"
import type { ToolLimits } from "../tools"

export type SessionRecord = { id: string; tokenHash: string; createdAt: Date; expiresAt: Date }

export type FileRecord = {
  id: string
  sessionId: string
  kind: "input" | "output"
  toolId: string
  jobId?: string
  objectKey: string
  /** Sanitized display name, used for the download. Deleted with the record. */
  name: string
  declaredMime?: string
  detectedFormat?: string
  size: number
  state: FileState
  errorCode?: string
  uploadIdempotencyKey?: string
  createdAt: Date
  expiresAt: Date
}

export type JobRecord = {
  id: string
  sessionId: string
  toolId: string
  inputFileIds: string[]
  outputFileIds: string[]
  options: Record<string, unknown>
  status: JobStatus
  progress?: number
  idempotencyKey: string
  attempts: number
  errorCode?: string
  createdAt: Date
  queuedAt?: Date
  startedAt?: Date
  completedAt?: Date
  expiresAt?: Date
  /** Set once stored objects have been removed. */
  cleanedAt?: Date
}

export type ToolOverride = {
  toolId: string
  enabled: boolean
  limits?: Partial<ToolLimits>
  updatedAt: Date
  updatedBy: string
}

export type AuditEvent = { action: string; subject: string; detail: string; at: Date }

export type UsageTotals = { jobs: number; bytes: number }

export type StoreStats = {
  jobsByStatus: Record<string, number>
  /** Files past their expiry that still exist: should stay near zero. */
  filesPendingDeletion: number
  /** How long the oldest of those has been overdue (deletion lag). */
  deletionLagMs: number
}

/**
 * Metadata only: IDs, states, sizes and timings. Never file bytes or extracted text.
 * Every state change is a compare-and-set: it applies only if the record is still in an
 * expected state, and returns null otherwise.
 */
export interface MetadataStore {
  init(): Promise<void>
  close(): Promise<void>
  ping(): Promise<boolean>

  insertSession(session: SessionRecord): Promise<void>
  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>
  deleteExpiredSessions(now: Date): Promise<number>

  insertFile(file: FileRecord): Promise<void>
  getFile(id: string): Promise<FileRecord | null>
  findUpload(sessionId: string, idempotencyKey: string): Promise<FileRecord | null>
  updateFile(
    id: string,
    fromStates: FileRecord["state"][],
    patch: Partial<FileRecord>,
  ): Promise<FileRecord | null>
  /** Files whose retention has passed and are not yet deleted. */
  listFilesToDelete(now: Date, limit: number): Promise<FileRecord[]>
  /** Every live object key, for the storage reconciler. */
  hasObjectKey(objectKey: string): Promise<boolean>

  insertJob(job: JobRecord): Promise<void>
  getJob(id: string): Promise<JobRecord | null>
  findJob(sessionId: string, idempotencyKey: string): Promise<JobRecord | null>
  updateJob(
    id: string,
    fromStatuses: JobStatus[],
    patch: Partial<JobRecord>,
  ): Promise<JobRecord | null>
  /** Terminal jobs past their expiry, whose files still need deleting. */
  listJobsToExpire(now: Date, limit: number): Promise<JobRecord[]>
  /** Jobs stuck in "processing" since before `startedBefore` (crashed workers). */
  listStuckJobs(startedBefore: Date, limit: number): Promise<JobRecord[]>

  /** Atomically add to a subject's usage for a day and return the new totals. */
  addUsage(subject: string, day: string, add: UsageTotals): Promise<UsageTotals>
  getUsage(subject: string, day: string): Promise<UsageTotals>

  /** For monitoring: jobs per status, and how far deletion is behind schedule. */
  stats(now: Date): Promise<StoreStats>

  getToolOverride(toolId: string): Promise<ToolOverride | null>
  listToolOverrides(): Promise<ToolOverride[]>
  saveToolOverride(override: ToolOverride): Promise<void>
  insertAudit(event: AuditEvent): Promise<void>
}
