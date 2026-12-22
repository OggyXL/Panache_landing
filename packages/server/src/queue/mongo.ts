import { randomBytes } from "node:crypto"
import type { Collection, Db } from "mongodb"
import type { JobQueue, Lease, QueueName } from "./types"

type MessageDoc = {
  _id: string
  queue: QueueName
  jobId: string
  availableAt: Date
  attempts: number
  createdAt: Date
  leaseToken?: string
}

/**
 * Durable queue on MongoDB: a message is leased by atomically pushing its `availableAt` into
 * the future, so a crashed worker's message reappears when the lease expires. No extra
 * service to run; swap for a managed queue (SQS, Pub/Sub) behind the same interface if needed.
 */
export class MongoQueue implements JobQueue {
  private messages: Collection<MessageDoc>
  private dead: Collection<{
    jobId: string
    queue: QueueName
    reason: string
    at: Date
    attempts: number
  }>

  constructor(db: Db) {
    this.messages = db.collection("queueMessages")
    this.dead = db.collection("queueDeadLetters")
  }

  async init() {
    await this.messages.createIndex({ queue: 1, availableAt: 1 })
    await this.dead.createIndex({ at: 1 })
  }

  async enqueue(queue: QueueName, jobId: string, delayMs = 0) {
    const now = new Date()
    await this.messages.insertOne({
      _id: randomBytes(12).toString("hex"),
      queue,
      jobId,
      availableAt: new Date(now.getTime() + delayMs),
      attempts: 0,
      createdAt: now,
    })
  }

  async lease(queue: QueueName, leaseMs: number): Promise<Lease | null> {
    const now = new Date()
    const token = randomBytes(12).toString("hex")
    const message = await this.messages.findOneAndUpdate(
      { queue, availableAt: { $lte: now } },
      {
        $set: { availableAt: new Date(now.getTime() + leaseMs), leaseToken: token },
        $inc: { attempts: 1 },
      },
      { sort: { availableAt: 1 }, returnDocument: "after" },
    )
    if (!message) return null
    // Every follow-up applies only while we still hold this lease.
    const mine = { _id: message._id, leaseToken: token }
    return {
      jobId: message.jobId,
      attempt: message.attempts,
      ack: async () => {
        await this.messages.deleteOne(mine)
      },
      retry: async (delayMs) => {
        await this.messages.updateOne(mine, {
          $set: { availableAt: new Date(Date.now() + delayMs) },
          $unset: { leaseToken: "" },
        })
      },
      deadLetter: async (reason) => {
        await this.dead.insertOne({
          jobId: message.jobId,
          queue,
          reason,
          at: new Date(),
          attempts: message.attempts,
        })
        await this.messages.deleteOne(mine)
      },
      extend: async (ms) => {
        await this.messages.updateOne(mine, { $set: { availableAt: new Date(Date.now() + ms) } })
      },
    }
  }

  async stats(queue: QueueName) {
    const [waiting, oldest, deadLettered] = await Promise.all([
      this.messages.countDocuments({ queue }),
      this.messages.find({ queue }).sort({ createdAt: 1 }).limit(1).next(),
      this.dead.countDocuments({ queue }),
    ])
    return {
      waiting,
      oldestAgeMs: oldest ? Date.now() - oldest.createdAt.getTime() : 0,
      deadLettered,
    }
  }
}
