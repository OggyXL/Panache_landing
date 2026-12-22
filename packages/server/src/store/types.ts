import type { FileState, JobStatus, PlanCode } from "@filemora/shared"
import type { ToolLimits } from "../tools"

export type SessionRecord = {
  id: string
  tokenHash: string
  /** Set for a signed-in session; anonymous sessions have none. */
  userId?: string
  createdAt: Date
  expiresAt: Date
}

export type BillingState = {
  provider: string
  customerId?: string
  subscriptionId?: string
  /** The provider's subscription status, as last confirmed with the provider. */
  status?: string
  priceId?: string
  currentPeriodEnd?: Date
  cancelAtPeriodEnd?: boolean
  reconciledAt?: Date
}

export type UserRecord = {
  id: string
  /** Normalized (trimmed, lower case); unique. */
  email: string
  passwordHash: string
  emailVerifiedAt?: Date
  /** Derived from billing; changed only after the provider confirms it. */
  plan: PlanCode
  billing?: BillingState
  preferences: { keepHistory: boolean }
  createdAt: Date
  updatedAt: Date
}

export type AuthTokenPurpose = "verify-email" | "reset-password"

/** Single-use email link token, stored only as a keyed hash. */
export type AuthTokenRecord = {
  id: string
  userId: string
  purpose: AuthTokenPurpose
  tokenHash: string
  createdAt: Date
  expiresAt: Date
  usedAt?: Date
}

/** Processing history: metadata only, never file names or contents. */
export type HistoryRecord = {
  id: string
  userId: string
  jobId: string
  toolId: string
  status: "succeeded" | "failed" | "cancelled"
  fileCount: number
  inputBytes: number
  outputBytes: number
  durationMs?: number
  createdAt: Date
  expiresAt: Date
}

/** Accounting record of a provider payment. Never card data. */
export type PaymentRecord = {
  id: string
  userId: string
  provider: string
  providerPaymentId: string
  customerId?: string
  status: string
  amountMinor: number
  currency: string
  planCode: PlanCode
  periodStart?: Date
  periodEnd?: Date
  createdAt: Date
}

export type HistoryCursor = { createdAt: Date; id: string }

export type FileRecord = {
  id: string
  sessionId: string
  /** Owner when created by a signed-in session: the account owns it on every device. */
  userId?: string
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
  userId?: string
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
  deleteSession(id: string): Promise<void>
  /** Sign out everywhere, optionally keeping one session. */
  deleteUserSessions(userId: string, exceptSessionId?: string): Promise<number>

  /** Throws `DuplicateError` when the email is taken. */
  insertUser(user: UserRecord): Promise<void>
  getUser(id: string): Promise<UserRecord | null>
  findUserByEmail(email: string): Promise<UserRecord | null>
  findUserByCustomerId(customerId: string): Promise<UserRecord | null>
  updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null>
  deleteUser(id: string): Promise<void>
  /** Users with a provider customer, least recently reconciled first. */
  listUsersToReconcile(before: Date, limit: number): Promise<UserRecord[]>

  insertAuthToken(token: AuthTokenRecord): Promise<void>
  /** Atomically mark an unused, unexpired token used and return it; null otherwise. */
  consumeAuthToken(
    tokenHash: string,
    purpose: AuthTokenPurpose,
    now: Date,
  ): Promise<AuthTokenRecord | null>
  deleteAuthTokens(userId: string, purpose?: AuthTokenPurpose): Promise<void>

  /** One entry per job: writing it again replaces it. */
  saveHistory(entry: HistoryRecord): Promise<void>
  /** Newest first, after `cursor`. */
  listHistory(userId: string, cursor: HistoryCursor | null, limit: number): Promise<HistoryRecord[]>
  deleteHistory(userId: string): Promise<number>
  deleteExpiredHistory(now: Date): Promise<number>

  /** Live (not deleted) files and unfinished jobs of an account, for clearing and deletion. */
  listUserFiles(userId: string, limit: number): Promise<FileRecord[]>
  listUserJobs(userId: string, limit: number): Promise<JobRecord[]>
  deleteUserJobs(userId: string): Promise<number>

  /** Idempotent on providerPaymentId. */
  savePayment(payment: PaymentRecord): Promise<void>
  listPayments(userId: string): Promise<PaymentRecord[]>
  /**
   * Record a provider webhook event. Returns "new" the first time, "pending" if it was seen
   * but never finished (process it again), and "processed" once marked done.
   */
  claimWebhookEvent(id: string, type: string, now: Date): Promise<"new" | "pending" | "processed">
  markWebhookProcessed(id: string, now: Date): Promise<void>

  insertFile(file: FileRecord): Promise<void>
  getFile(id: string): Promise<FileRecord | null>
  findUpload(sessionId: string, idempotencyKey: string): Promise<FileRecord | null>
  updateFile(
    id: string,
    fromStates: FileRecord["state"][],
    patch: Partial<FileRecord>,
  ): Promise<FileRecord | null>
  /** Atomically attach a ready, unused input to a job. False if it is taken or not ready. */
  claimFile(id: string, jobId: string, expiresAt: Date): Promise<boolean>
  /** Undo `claimFile` when the job could not be created. */
  releaseFile(id: string, jobId: string): Promise<void>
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

  /** Atomically add to a subject's usage for a window and return the new totals. */
  addUsage(subject: string, day: string, add: UsageTotals): Promise<UsageTotals>
  /**
   * Atomically add to a subject's usage only if the result stays within `limits`, and return
   * the new totals; null (and nothing added) if it would go over. Safe under concurrency.
   */
  tryAddUsage(
    subject: string,
    day: string,
    add: UsageTotals,
    limits: UsageTotals,
  ): Promise<UsageTotals | null>
  getUsage(subject: string, day: string): Promise<UsageTotals>

  /** For monitoring: jobs per status, and how far deletion is behind schedule. */
  stats(now: Date): Promise<StoreStats>

  getToolOverride(toolId: string): Promise<ToolOverride | null>
  listToolOverrides(): Promise<ToolOverride[]>
  saveToolOverride(override: ToolOverride): Promise<void>
  insertAudit(event: AuditEvent): Promise<void>
}

/** A unique field (such as an account's email) is already taken. */
export class DuplicateError extends Error {
  constructor(readonly field: string) {
    super(`Duplicate ${field}`)
    this.name = "DuplicateError"
  }
}
