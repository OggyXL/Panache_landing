import { MongoClient, type Collection, type Db } from "mongodb"
import type { JobStatus } from "@filemora/shared"
import type {
  AuditEvent,
  FileRecord,
  JobRecord,
  MetadataStore,
  SessionRecord,
  ToolOverride,
  StoreStats,
  UsageTotals,
} from "./types"

type WithId<T extends { id: string }> = Omit<T, "id"> & { _id: string }
const toDoc = <T extends { id: string }>({ id, ...rest }: T) => ({ _id: id, ...rest }) as WithId<T>
/** MongoDB `_id` back to the record's `id`. */
function strip<T>(doc: unknown): T | null {
  if (!doc) return null
  const { _id, ...rest } = doc as { _id: string }
  return { id: _id, ...rest } as T
}

/**
 * MongoDB metadata store (docs/file-platform/04-data-model.md). Collections are created with
 * the indexes the queries need; TTL indexes only clean up metadata, never stored objects.
 */
export class MongoStore implements MetadataStore {
  private client: MongoClient
  private db!: Db
  private sessions!: Collection<WithId<SessionRecord>>
  private files!: Collection<WithId<FileRecord>>
  private jobs!: Collection<WithId<JobRecord>>
  private usage!: Collection<{ _id: string; jobs: number; bytes: number; expiresAt: Date }>
  private overrides!: Collection<WithId<ToolOverride & { id: string }>>
  private audit!: Collection<AuditEvent>

  constructor(
    url: string,
    private readonly dbName: string,
  ) {
    this.client = new MongoClient(url, { maxPoolSize: 20, retryWrites: true })
  }

  get database(): Db {
    return this.db
  }

  async init() {
    await this.client.connect()
    this.db = this.client.db(this.dbName)
    this.sessions = this.db.collection("sessions")
    this.files = this.db.collection("files")
    this.jobs = this.db.collection("conversionJobs")
    this.usage = this.db.collection("usageLimits")
    this.overrides = this.db.collection("toolMetadata")
    this.audit = this.db.collection("auditEvents")
    await Promise.all([
      this.sessions.createIndex({ tokenHash: 1 }, { unique: true }),
      this.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      this.files.createIndex(
        { sessionId: 1, uploadIdempotencyKey: 1 },
        { unique: true, partialFilterExpression: { uploadIdempotencyKey: { $type: "string" } } },
      ),
      this.files.createIndex({ state: 1, expiresAt: 1 }),
      this.files.createIndex({ objectKey: 1 }),
      this.jobs.createIndex({ sessionId: 1, idempotencyKey: 1 }, { unique: true }),
      this.jobs.createIndex({ status: 1, expiresAt: 1 }),
      this.jobs.createIndex({ status: 1, startedAt: 1 }),
      this.usage.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      this.audit.createIndex({ at: 1 }),
    ])
  }

  async close() {
    await this.client.close()
  }

  async ping() {
    try {
      await this.db.command({ ping: 1 })
      return true
    } catch {
      return false
    }
  }

  async insertSession(session: SessionRecord) {
    await this.sessions.insertOne(toDoc(session))
  }
  async findSessionByTokenHash(tokenHash: string) {
    return strip<SessionRecord>(await this.sessions.findOne({ tokenHash }))
  }
  async deleteExpiredSessions(now: Date) {
    return (await this.sessions.deleteMany({ expiresAt: { $lte: now } })).deletedCount
  }

  async insertFile(file: FileRecord) {
    await this.files.insertOne(toDoc(file))
  }
  async getFile(id: string) {
    return strip<FileRecord>(await this.files.findOne({ _id: id }))
  }
  async findUpload(sessionId: string, key: string) {
    return strip<FileRecord>(await this.files.findOne({ sessionId, uploadIdempotencyKey: key }))
  }
  async updateFile(id: string, from: FileRecord["state"][], patch: Partial<FileRecord>) {
    const set = { ...patch }
    delete set.id
    return strip<FileRecord>(
      await this.files.findOneAndUpdate(
        { _id: id, state: { $in: from } },
        { $set: set },
        { returnDocument: "after" },
      ),
    )
  }
  async listFilesToDelete(now: Date, limit: number) {
    const docs = await this.files
      .find({ state: { $ne: "deleted" }, expiresAt: { $lte: now } })
      .limit(limit)
      .toArray()
    return docs.map((d) => strip<FileRecord>(d)!)
  }
  async hasObjectKey(objectKey: string) {
    return (
      (await this.files.countDocuments({ objectKey, state: { $ne: "deleted" } }, { limit: 1 })) > 0
    )
  }

  async insertJob(job: JobRecord) {
    await this.jobs.insertOne(toDoc(job))
  }
  async getJob(id: string) {
    return strip<JobRecord>(await this.jobs.findOne({ _id: id }))
  }
  async findJob(sessionId: string, key: string) {
    return strip<JobRecord>(await this.jobs.findOne({ sessionId, idempotencyKey: key }))
  }
  async updateJob(id: string, from: JobStatus[], patch: Partial<JobRecord>) {
    const set = { ...patch }
    delete set.id
    return strip<JobRecord>(
      await this.jobs.findOneAndUpdate(
        { _id: id, status: { $in: from } },
        { $set: set },
        { returnDocument: "after" },
      ),
    )
  }
  async listJobsToExpire(now: Date, limit: number) {
    const docs = await this.jobs
      .find({ status: { $in: ["succeeded", "failed", "cancelled"] }, expiresAt: { $lte: now } })
      .limit(limit)
      .toArray()
    return docs.map((d) => strip<JobRecord>(d)!)
  }
  async listStuckJobs(startedBefore: Date, limit: number) {
    const docs = await this.jobs
      .find({ status: "processing", startedAt: { $lt: startedBefore } })
      .limit(limit)
      .toArray()
    return docs.map((d) => strip<JobRecord>(d)!)
  }

  async addUsage(subject: string, day: string, add: UsageTotals) {
    const doc = await this.usage.findOneAndUpdate(
      { _id: `${subject}:${day}` },
      {
        $inc: { jobs: add.jobs, bytes: add.bytes },
        $setOnInsert: { expiresAt: new Date(Date.parse(day) + 2 * 24 * 3600 * 1000) },
      },
      { upsert: true, returnDocument: "after" },
    )
    return { jobs: doc?.jobs ?? add.jobs, bytes: doc?.bytes ?? add.bytes }
  }
  async getUsage(subject: string, day: string) {
    const doc = await this.usage.findOne({ _id: `${subject}:${day}` })
    return { jobs: doc?.jobs ?? 0, bytes: doc?.bytes ?? 0 }
  }

  async stats(now: Date): Promise<StoreStats> {
    const [byStatus, pending, oldest] = await Promise.all([
      this.jobs
        .aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }])
        .toArray(),
      this.files.countDocuments({ state: { $ne: "deleted" }, expiresAt: { $lte: now } }),
      this.files
        .find({ state: { $ne: "deleted" }, expiresAt: { $lte: now } })
        .sort({ expiresAt: 1 })
        .limit(1)
        .next(),
    ])
    return {
      jobsByStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.n])),
      filesPendingDeletion: pending,
      deletionLagMs: oldest ? now.getTime() - oldest.expiresAt.getTime() : 0,
    }
  }

  async getToolOverride(toolId: string) {
    const doc = await this.overrides.findOne({ _id: toolId })
    if (!doc) return null
    const { _id, ...rest } = doc
    return { ...rest, toolId: _id } as ToolOverride
  }
  async listToolOverrides() {
    const docs = await this.overrides.find().toArray()
    return docs.map(({ _id, ...rest }) => ({ ...rest, toolId: _id }) as ToolOverride)
  }
  async saveToolOverride(override: ToolOverride) {
    const { toolId, ...rest } = override
    await this.overrides.updateOne({ _id: toolId }, { $set: rest }, { upsert: true })
  }
  async insertAudit(event: AuditEvent) {
    await this.audit.insertOne(event)
  }
}
