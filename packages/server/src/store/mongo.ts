import { MongoClient, MongoServerError, type Collection, type Db } from "mongodb"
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
  type StoreStats,
  type UsageTotals,
  type UserRecord,
} from "./types"

const isDuplicate = (error: unknown) => error instanceof MongoServerError && error.code === 11000
const TERMINAL = ["succeeded", "failed", "cancelled", "expired", "deleted"]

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
  private users!: Collection<WithId<UserRecord>>
  private authTokens!: Collection<WithId<AuthTokenRecord>>
  private history!: Collection<WithId<HistoryRecord>>
  private payments!: Collection<WithId<PaymentRecord>>
  private webhookEvents!: Collection<{
    _id: string
    type: string
    receivedAt: Date
    processedAt?: Date
  }>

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
    this.users = this.db.collection("users")
    this.authTokens = this.db.collection("authTokens")
    this.history = this.db.collection("processingHistory")
    this.payments = this.db.collection("payments")
    this.webhookEvents = this.db.collection("webhookEvents")
    await Promise.all([
      this.sessions.createIndex({ userId: 1 }, { sparse: true }),
      this.users.createIndex({ email: 1 }, { unique: true }),
      this.users.createIndex({ "billing.customerId": 1 }, { sparse: true }),
      this.users.createIndex({ "billing.reconciledAt": 1 }, { sparse: true }),
      this.authTokens.createIndex({ tokenHash: 1 }, { unique: true }),
      this.authTokens.createIndex({ userId: 1 }),
      this.authTokens.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      this.history.createIndex({ jobId: 1 }, { unique: true }),
      this.history.createIndex({ userId: 1, createdAt: -1, _id: -1 }),
      this.history.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      this.payments.createIndex({ providerPaymentId: 1 }, { unique: true }),
      this.payments.createIndex({ userId: 1, createdAt: -1 }),
      // Event IDs are kept 30 days: longer than any provider retries a delivery.
      this.webhookEvents.createIndex({ receivedAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 }),
      this.files.createIndex({ userId: 1, state: 1 }, { sparse: true }),
      this.jobs.createIndex({ userId: 1, status: 1 }, { sparse: true }),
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

  async deleteSession(id: string) {
    await this.sessions.deleteOne({ _id: id })
  }
  async deleteUserSessions(userId: string, exceptSessionId?: string) {
    const filter = exceptSessionId ? { userId, _id: { $ne: exceptSessionId } } : { userId }
    return (await this.sessions.deleteMany(filter)).deletedCount
  }

  async insertUser(user: UserRecord) {
    try {
      await this.users.insertOne(toDoc(user))
    } catch (error) {
      if (isDuplicate(error)) throw new DuplicateError("email")
      throw error
    }
  }
  async getUser(id: string) {
    return strip<UserRecord>(await this.users.findOne({ _id: id }))
  }
  async findUserByEmail(email: string) {
    return strip<UserRecord>(await this.users.findOne({ email }))
  }
  async findUserByCustomerId(customerId: string) {
    return strip<UserRecord>(await this.users.findOne({ "billing.customerId": customerId }))
  }
  async updateUser(id: string, patch: Partial<UserRecord>) {
    const set = { ...patch }
    delete set.id
    try {
      return strip<UserRecord>(
        await this.users.findOneAndUpdate({ _id: id }, { $set: set }, { returnDocument: "after" }),
      )
    } catch (error) {
      if (isDuplicate(error)) throw new DuplicateError("email")
      throw error
    }
  }
  async deleteUser(id: string) {
    await this.users.deleteOne({ _id: id })
  }
  async listUsersToReconcile(before: Date, limit: number) {
    const docs = await this.users
      .find({
        "billing.customerId": { $exists: true },
        $or: [
          { "billing.reconciledAt": { $exists: false } },
          { "billing.reconciledAt": { $lt: before } },
        ],
      })
      .sort({ "billing.reconciledAt": 1 })
      .limit(limit)
      .toArray()
    return docs.map((d) => strip<UserRecord>(d)!)
  }

  async insertAuthToken(token: AuthTokenRecord) {
    await this.authTokens.insertOne(toDoc(token))
  }
  async consumeAuthToken(tokenHash: string, purpose: AuthTokenPurpose, now: Date) {
    return strip<AuthTokenRecord>(
      await this.authTokens.findOneAndUpdate(
        { tokenHash, purpose, usedAt: { $exists: false }, expiresAt: { $gt: now } },
        { $set: { usedAt: now } },
        { returnDocument: "after" },
      ),
    )
  }
  async deleteAuthTokens(userId: string, purpose?: AuthTokenPurpose) {
    await this.authTokens.deleteMany(purpose ? { userId, purpose } : { userId })
  }

  async saveHistory(entry: HistoryRecord) {
    const { id, ...rest } = entry
    await this.history.updateOne(
      { jobId: entry.jobId },
      { $set: rest, $setOnInsert: { _id: id } },
      { upsert: true },
    )
  }
  async listHistory(userId: string, cursor: HistoryCursor | null, limit: number) {
    const filter = cursor
      ? {
          userId,
          $or: [
            { createdAt: { $lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
          ],
        }
      : { userId }
    const docs = await this.history
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .toArray()
    return docs.map((d) => strip<HistoryRecord>(d)!)
  }
  async deleteHistory(userId: string) {
    return (await this.history.deleteMany({ userId })).deletedCount
  }
  async deleteExpiredHistory(now: Date) {
    return (await this.history.deleteMany({ expiresAt: { $lte: now } })).deletedCount
  }

  async listUserFiles(userId: string, limit: number) {
    const docs = await this.files
      .find({ userId, state: { $ne: "deleted" } })
      .limit(limit)
      .toArray()
    return docs.map((d) => strip<FileRecord>(d)!)
  }
  async listUserJobs(userId: string, limit: number) {
    const docs = await this.jobs
      .find({ userId, status: { $nin: TERMINAL as JobStatus[] } })
      .limit(limit)
      .toArray()
    return docs.map((d) => strip<JobRecord>(d)!)
  }
  async deleteUserJobs(userId: string) {
    return (await this.jobs.deleteMany({ userId })).deletedCount
  }

  async savePayment(payment: PaymentRecord) {
    const { id, ...rest } = payment
    await this.payments.updateOne(
      { providerPaymentId: payment.providerPaymentId },
      { $set: rest, $setOnInsert: { _id: id } },
      { upsert: true },
    )
  }
  async listPayments(userId: string) {
    const docs = await this.payments.find({ userId }).sort({ createdAt: -1 }).toArray()
    return docs.map((d) => strip<PaymentRecord>(d)!)
  }
  async claimWebhookEvent(id: string, type: string, now: Date) {
    try {
      await this.webhookEvents.insertOne({ _id: id, type, receivedAt: now })
      return "new" as const
    } catch (error) {
      if (!isDuplicate(error)) throw error
      const seen = await this.webhookEvents.findOne({ _id: id })
      return seen?.processedAt ? ("processed" as const) : ("pending" as const)
    }
  }
  async markWebhookProcessed(id: string, now: Date) {
    await this.webhookEvents.updateOne({ _id: id }, { $set: { processedAt: now } })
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
  async claimFile(id: string, jobId: string, expiresAt: Date) {
    const result = await this.files.updateOne(
      { _id: id, state: "ready", jobId: { $exists: false } },
      { $set: { jobId, expiresAt } },
    )
    return result.modifiedCount === 1
  }
  async releaseFile(id: string, jobId: string) {
    await this.files.updateOne({ _id: id, jobId }, { $unset: { jobId: "" } })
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
  async tryAddUsage(subject: string, day: string, add: UsageTotals, limits: UsageTotals) {
    const _id = `${subject}:${day}`
    // Make sure the counter exists, then increment only if the result stays within the limits:
    // a single conditional update, so concurrent requests can never overshoot.
    try {
      await this.usage.updateOne(
        { _id },
        {
          $setOnInsert: {
            jobs: 0,
            bytes: 0,
            expiresAt: new Date(Date.parse(day) + 2 * 24 * 3600 * 1000),
          },
        },
        { upsert: true },
      )
    } catch (error) {
      if (!isDuplicate(error)) throw error // two first requests raced; the counter exists now
    }
    const doc = await this.usage.findOneAndUpdate(
      { _id, jobs: { $lte: limits.jobs - add.jobs }, bytes: { $lte: limits.bytes - add.bytes } },
      { $inc: { jobs: add.jobs, bytes: add.bytes } },
      { returnDocument: "after" },
    )
    return doc ? { jobs: doc.jobs, bytes: doc.bytes } : null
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
