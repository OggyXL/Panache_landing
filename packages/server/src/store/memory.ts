import type { JobStatus } from "@filemora/shared"
import type {
  AuditEvent,
  FileRecord,
  JobRecord,
  MetadataStore,
  SessionRecord,
  ToolOverride,
  UsageTotals,
} from "./types"

const clone = <T>(value: T): T => structuredClone(value)

/** In-memory store for development and tests. Same contract as the MongoDB store. */
export class MemoryStore implements MetadataStore {
  sessions = new Map<string, SessionRecord>()
  files = new Map<string, FileRecord>()
  jobs = new Map<string, JobRecord>()
  usage = new Map<string, UsageTotals>()
  overrides = new Map<string, ToolOverride>()
  audit: AuditEvent[] = []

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
