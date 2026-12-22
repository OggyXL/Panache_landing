export type QueueName = "validate" | "image" | "pdf" | "office"

export type Lease = {
  jobId: string
  /** 1 for the first delivery. */
  attempt: number
  /** Finished (successfully or not): remove the message. */
  ack(): Promise<void>
  /** Try again later (transient failure). */
  retry(delayMs: number): Promise<void>
  /** Give up: move to the dead-letter collection for inspection. */
  deadLetter(reason: string): Promise<void>
  /** Keep the lease while a long job runs. */
  extend(ms: number): Promise<void>
}

/**
 * Durable work queue with leases (visibility timeouts): a message leased by a worker that
 * crashes becomes available again when the lease runs out. Separate queues per resource class,
 * so slow PDF jobs never starve quick image jobs.
 */
export interface JobQueue {
  init(): Promise<void>
  enqueue(queue: QueueName, jobId: string, delayMs?: number): Promise<void>
  lease(queue: QueueName, leaseMs: number): Promise<Lease | null>
  /** Messages waiting, and the age of the oldest, for monitoring and autoscaling. */
  stats(queue: QueueName): Promise<{ waiting: number; oldestAgeMs: number; deadLettered: number }>
}
