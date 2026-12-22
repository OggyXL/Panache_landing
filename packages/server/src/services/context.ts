import { createMailer, type Mailer } from "../auth/mailer"
import { StripeBilling } from "../billing/stripe"
import type { BillingProvider } from "../billing/types"
import type { Config } from "../config"
import type { JobQueue } from "../queue/types"
import { MemoryQueue } from "../queue/memory"
import { MongoQueue } from "../queue/mongo"
import { ClamAvScanner, NoScanner, type MalwareScanner } from "../scanner"
import { LocalStorage } from "../storage/local"
import { S3Storage } from "../storage/s3"
import type { ObjectStorage } from "../storage/types"
import { MemoryStore } from "../store/memory"
import { MongoStore } from "../store/mongo"
import type { MetadataStore } from "../store/types"

export type Services = {
  config: Config
  store: MetadataStore
  storage: ObjectStorage
  queue: JobQueue
  scanner: MalwareScanner
  mailer: Mailer
  /** Null when paid plans are off (BILLING_PROVIDER=none). */
  billing: BillingProvider | null
  close(): Promise<void>
}

/** Build the configured drivers and connect them. */
export async function createServices(config: Config): Promise<Services> {
  let store: MetadataStore
  let queue: JobQueue
  if (config.DATABASE_DRIVER === "mongodb") {
    const mongo = new MongoStore(config.DATABASE_URL!, config.DATABASE_NAME)
    await mongo.init()
    store = mongo
    queue = config.QUEUE_DRIVER === "mongodb" ? new MongoQueue(mongo.database) : new MemoryQueue()
  } else {
    store = new MemoryStore()
    queue = new MemoryQueue()
  }
  await queue.init()

  const storage: ObjectStorage =
    config.STORAGE_DRIVER === "s3"
      ? new S3Storage({
          bucket: config.S3_BUCKET!,
          region: config.S3_REGION,
          endpoint: config.S3_ENDPOINT,
          accessKeyId: config.S3_ACCESS_KEY_ID,
          secretAccessKey: config.S3_SECRET_ACCESS_KEY,
          forcePathStyle: config.S3_FORCE_PATH_STYLE,
          publicEndpoint: config.S3_PUBLIC_ENDPOINT,
        })
      : new LocalStorage(config.LOCAL_STORAGE_DIR, config.API_PUBLIC_URL, config.SIGNING_SECRET)

  const scanner: MalwareScanner =
    config.MALWARE_SCANNER === "clamav"
      ? new ClamAvScanner(config.CLAMAV_HOST, config.CLAMAV_PORT)
      : new NoScanner()

  const mailer = createMailer(config)
  const billing =
    config.BILLING_PROVIDER === "stripe"
      ? new StripeBilling(
          config.STRIPE_SECRET_KEY!,
          config.STRIPE_WEBHOOK_SECRET!,
          config.STRIPE_API_BASE,
        )
      : null

  return { config, store, storage, queue, scanner, mailer, billing, close: () => store.close() }
}
