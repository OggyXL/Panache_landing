import type { JobQueue, Lease, QueueName } from "./types"

type Message = {
  queue: QueueName
  jobId: string
  availableAt: number
  attempts: number
  createdAt: number
}

/** In-process queue for development and tests. Same lease semantics as the MongoDB queue. */
export class MemoryQueue implements JobQueue {
  messages: Message[] = []
  dead: { jobId: string; reason: string }[] = []

  async init() {}

  async enqueue(queue: QueueName, jobId: string, delayMs = 0) {
    const now = Date.now()
    this.messages.push({ queue, jobId, availableAt: now + delayMs, attempts: 0, createdAt: now })
  }

  async lease(queue: QueueName, leaseMs: number): Promise<Lease | null> {
    const now = Date.now()
    const message = this.messages.find((m) => m.queue === queue && m.availableAt <= now)
    if (!message) return null
    message.attempts++
    message.availableAt = now + leaseMs
    const remove = () => {
      this.messages = this.messages.filter((m) => m !== message)
    }
    return {
      jobId: message.jobId,
      attempt: message.attempts,
      ack: async () => remove(),
      retry: async (delayMs) => {
        message.availableAt = Date.now() + delayMs
      },
      deadLetter: async (reason) => {
        remove()
        this.dead.push({ jobId: message.jobId, reason })
      },
      extend: async (ms) => {
        message.availableAt = Date.now() + ms
      },
    }
  }

  async stats(queue: QueueName) {
    const waiting = this.messages.filter((m) => m.queue === queue)
    const oldest = Math.min(...waiting.map((m) => m.createdAt), Date.now())
    return {
      waiting: waiting.length,
      oldestAgeMs: Date.now() - oldest,
      deadLettered: this.dead.length,
    }
  }
}
