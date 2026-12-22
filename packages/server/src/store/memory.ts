import type { JobStatus } from "@filemora/shared"
import {
  DuplicateError,
  type AuditEvent,
  type AuthTokenPurpose,
  type AuthTokenRecord,
  type FileRecord,
  type HistoryCursor,
  type HistoryRecord,
  type JobRecord,
  type MetadataStore,
  type PaymentRecord,
  type SessionRecord,
  type ToolOverride,
  type UsageTotals,
  type UserRecord,
} from "./types"

const TERMINAL = ["succeeded", "failed", "cancelled", "expired", "deleted"]

const clone = <T>(value: T): T => structuredClone(value)

/** In-memory store for development and tests. Same contract as the MongoDB store. */
export class MemoryStore implements MetadataStore {
  sessions = new Map<string, SessionRecord>()
  files = new Map<string, FileRecord>()
  jobs = new Map<string, JobRecord>()
  usage = new Map<string, UsageTotals>()
  overrides = new Map<string, ToolOverride>()
  audit: AuditEvent[] = []
  users = new Map<string, UserRecord>()
  authTokens = new Map<string, AuthTokenRecord>()
  history = new Map<string, HistoryRecord>()
  payments = new Map<string, PaymentRecord>()
  webhookEvents = new Map<string, { type: string; receivedAt: Date; processedAt?: Date }>()

  async init() {}
  async close() {}
  async ping() {
    return true
  }

  async insertSession(session: SessionRecord) {
    this.sessions.set(session.id, clone(session))
  }
  async findSessionByTokenHash(tokenHash: string) {
    for (const s of this.sessions.values()) if (s.tokenHash === tokenHash) return clone(s)
    return null
  }
  async deleteExpiredSessions(now: Date) {
    let n = 0
    for (const [id, s] of this.sessions) {
      if (s.expiresAt <= now) {
        this.sessions.delete(id)
        n++
      }
    }
    return n
  }

  async deleteSession(id: string) {
    this.sessions.delete(id)
  }
  async deleteUserSessions(userId: string, exceptSessionId?: string) {
    let n = 0
    for (const [id, s] of this.sessions) {
      if (s.userId === userId && id !== exceptSessionId) {
        this.sessions.delete(id)
        n++
      }
    }
    return n
  }

  async insertUser(user: UserRecord) {
    for (const u of this.users.values())
      if (u.email === user.email) throw new DuplicateError("email")
    this.users.set(user.id, clone(user))
  }
  async getUser(id: string) {
    const u = this.users.get(id)
    return u ? clone(u) : null
  }
  async findUserByEmail(email: string) {
    for (const u of this.users.values()) if (u.email === email) return clone(u)
    return null
  }
  async findUserByCustomerId(customerId: string) {
    for (const u of this.users.values()) if (u.billing?.customerId === customerId) return clone(u)
    return null
  }
  async updateUser(id: string, patch: Partial<UserRecord>) {
    const u = this.users.get(id)
    if (!u) return null
    if (patch.email && patch.email !== u.email) {
      for (const o of this.users.values())
        if (o.email === patch.email) throw new DuplicateError("email")
    }
    Object.assign(u, clone(patch))
    return clone(u)
  }
  async deleteUser(id: string) {
    this.users.delete(id)
  }
  async listUsersToReconcile(before: Date, limit: number) {
    return [...this.users.values()]
      .filter((u) => u.billing?.customerId && (u.billing.reconciledAt ?? new Date(0)) < before)
      .sort(
        (a, b) =>
          (a.billing!.reconciledAt?.getTime() ?? 0) - (b.billing!.reconciledAt?.getTime() ?? 0),
      )
      .slice(0, limit)
      .map(clone)
  }

  async insertAuthToken(token: AuthTokenRecord) {
    this.authTokens.set(token.id, clone(token))
  }
  async consumeAuthToken(tokenHash: string, purpose: AuthTokenPurpose, now: Date) {
    for (const t of this.authTokens.values()) {
      if (t.tokenHash === tokenHash && t.purpose === purpose && !t.usedAt && t.expiresAt > now) {
        t.usedAt = now
        return clone(t)
      }
    }
    return null
  }
  async deleteAuthTokens(userId: string, purpose?: AuthTokenPurpose) {
    for (const [id, t] of this.authTokens)
      if (t.userId === userId && (!purpose || t.purpose === purpose)) this.authTokens.delete(id)
  }

  async saveHistory(entry: HistoryRecord) {
    for (const [id, h] of this.history) if (h.jobId === entry.jobId) this.history.delete(id)
    this.history.set(entry.id, clone(entry))
  }
  async listHistory(userId: string, cursor: HistoryCursor | null, limit: number) {
    return [...this.history.values()]
      .filter((h) => h.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))
      .filter(
        (h) =>
          !cursor ||
          h.createdAt < cursor.createdAt ||
          (h.createdAt.getTime() === cursor.createdAt.getTime() && h.id < cursor.id),
      )
      .slice(0, limit)
      .map(clone)
  }
  async deleteHistory(userId: string) {
    let n = 0
    for (const [id, h] of this.history) {
      if (h.userId === userId) {
        this.history.delete(id)
        n++
      }
    }
    return n
  }
  async deleteExpiredHistory(now: Date) {
    let n = 0
    for (const [id, h] of this.history) {
      if (h.expiresAt <= now) {
        this.history.delete(id)
        n++
      }
    }
    return n
  }

  async listUserFiles(userId: string, limit: number) {
    return [...this.files.values()]
      .filter((f) => f.userId === userId && f.state !== "deleted")
      .slice(0, limit)
      .map(clone)
  }
  async listUserJobs(userId: string, limit: number) {
    return [...this.jobs.values()]
      .filter((j) => j.userId === userId && !TERMINAL.includes(j.status))
      .slice(0, limit)
      .map(clone)
  }
  async deleteUserJobs(userId: string) {
    let n = 0
    for (const [id, j] of this.jobs) {
      if (j.userId === userId) {
        this.jobs.delete(id)
        n++
      }
    }
    return n
  }

  async savePayment(payment: PaymentRecord) {
    for (const [id, p] of this.payments) {
      if (p.providerPaymentId === payment.providerPaymentId) {
        this.payments.set(id, { ...clone(payment), id })
        return
      }
    }
    this.payments.set(payment.id, clone(payment))
  }
  async listPayments(userId: string) {
    return [...this.payments.values()].filter((p) => p.userId === userId).map(clone)
  }
  async claimWebhookEvent(id: string, type: string, now: Date) {
    const seen = this.webhookEvents.get(id)
    if (!seen) {
      this.webhookEvents.set(id, { type, receivedAt: now })
      return "new" as const
    }
    return seen.processedAt ? ("processed" as const) : ("pending" as const)
  }
  async markWebhookProcessed(id: string, now: Date) {
    const seen = this.webhookEvents.get(id)
    if (seen) seen.processedAt = now
  }

  async insertFile(file: FileRecord) {
    this.files.set(file.id, clone(file))
  }
  async getFile(id: string) {
    const f = this.files.get(id)
    return f ? clone(f) : null
  }
  async findUpload(sessionId: string, key: string) {
    for (const f of this.files.values()) {
      if (f.sessionId === sessionId && f.uploadIdempotencyKey === key) return clone(f)
    }
    return null
  }
  async updateFile(id: string, from: FileRecord["state"][], patch: Partial<FileRecord>) {
    const f = this.files.get(id)
    if (!f || !from.includes(f.state)) return null
    Object.assign(f, clone(patch))
    return clone(f)
  }
  async claimFile(id: string, jobId: string, expiresAt: Date) {
    const f = this.files.get(id)
    if (!f || f.state !== "ready" || f.jobId) return false
    f.jobId = jobId
    f.expiresAt = expiresAt
    return true
  }
  async releaseFile(id: string, jobId: string) {
    const f = this.files.get(id)
    if (f && f.jobId === jobId) delete f.jobId
  }
  async listFilesToDelete(now: Date, limit: number) {
    return [...this.files.values()]
      .filter((f) => f.state !== "deleted" && f.expiresAt <= now)
      .slice(0, limit)
      .map(clone)
  }
  async hasObjectKey(objectKey: string) {
    for (const f of this.files.values())
      if (f.objectKey === objectKey && f.state !== "deleted") return true
    return false
  }

  async insertJob(job: JobRecord) {
    this.jobs.set(job.id, clone(job))
  }
  async getJob(id: string) {
    const j = this.jobs.get(id)
    return j ? clone(j) : null
  }
  async findJob(sessionId: string, key: string) {
    for (const j of this.jobs.values()) {
      if (j.sessionId === sessionId && j.idempotencyKey === key) return clone(j)
    }
    return null
  }
  async updateJob(id: string, from: JobStatus[], patch: Partial<JobRecord>) {
    const j = this.jobs.get(id)
    if (!j || !from.includes(j.status)) return null
    Object.assign(j, clone(patch))
    return clone(j)
  }
  async listJobsToExpire(now: Date, limit: number) {
    return [...this.jobs.values()]
      .filter(
        (j) =>
          ["succeeded", "failed", "cancelled"].includes(j.status) &&
          j.expiresAt &&
          j.expiresAt <= now,
      )
      .slice(0, limit)
      .map(clone)
  }
  async listStuckJobs(startedBefore: Date, limit: number) {
    return [...this.jobs.values()]
      .filter((j) => j.status === "processing" && j.startedAt && j.startedAt < startedBefore)
      .slice(0, limit)
      .map(clone)
  }

  async addUsage(subject: string, day: string, add: UsageTotals) {
    const key = `${subject}:${day}`
    const current = this.usage.get(key) ?? { jobs: 0, bytes: 0 }
    const next = { jobs: current.jobs + add.jobs, bytes: current.bytes + add.bytes }
    this.usage.set(key, next)
    return { ...next }
  }
  async tryAddUsage(subject: string, day: string, add: UsageTotals, limits: UsageTotals) {
    // No await between the check and the write, so this is atomic in a single process.
    const key = `${subject}:${day}`
    const current = this.usage.get(key) ?? { jobs: 0, bytes: 0 }
    const next = { jobs: current.jobs + add.jobs, bytes: current.bytes + add.bytes }
    if (next.jobs > limits.jobs || next.bytes > limits.bytes) return null
    this.usage.set(key, next)
    return { ...next }
  }
  async getUsage(subject: string, day: string) {
    return { ...(this.usage.get(`${subject}:${day}`) ?? { jobs: 0, bytes: 0 }) }
  }

  async stats(now: Date) {
    const jobsByStatus: Record<string, number> = {}
    for (const j of this.jobs.values()) jobsByStatus[j.status] = (jobsByStatus[j.status] ?? 0) + 1
    const overdue = [...this.files.values()].filter(
      (f) => f.state !== "deleted" && f.expiresAt <= now,
    )
    const oldest = Math.min(...overdue.map((f) => f.expiresAt.getTime()), now.getTime())
    return {
      jobsByStatus,
      filesPendingDeletion: overdue.length,
      deletionLagMs: now.getTime() - oldest,
    }
  }

  async getToolOverride(toolId: string) {
    const o = this.overrides.get(toolId)
    return o ? clone(o) : null
  }
  async listToolOverrides() {
    return [...this.overrides.values()].map(clone)
  }
  async saveToolOverride(override: ToolOverride) {
    this.overrides.set(override.toolId, clone(override))
  }
  async insertAudit(event: AuditEvent) {
    this.audit.push(clone(event))
  }
}
