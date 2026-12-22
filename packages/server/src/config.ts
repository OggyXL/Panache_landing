import { z } from "zod"

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .default("false")
  .transform((v) => v === "true" || v === "1")

const schema = z.object({
  APP_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),

  API_PORT: z.coerce.number().int().default(8080),
  /** Public base URL of the API, used to build local-storage URLs. */
  API_PUBLIC_URL: z.string().url().default("http://localhost:8080"),
  /** Browser origin(s) allowed to call the API (CORS), comma-separated. */
  WEB_ORIGIN: z.string().default("http://localhost:3000"),

  DATABASE_DRIVER: z.enum(["memory", "mongodb"]).default("memory"),
  DATABASE_URL: z.string().optional(),
  DATABASE_NAME: z.string().default("filemora"),

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  LOCAL_STORAGE_DIR: z.string().default(".data/storage"),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: bool,
  /** Public S3 address for browser-facing signed URLs, if the API reaches S3 differently. */
  S3_PUBLIC_ENDPOINT: z.string().optional(),

  QUEUE_DRIVER: z.enum(["memory", "mongodb"]).default("memory"),

  MALWARE_SCANNER: z.enum(["none", "clamav"]).default("none"),
  CLAMAV_HOST: z.string().default("127.0.0.1"),
  CLAMAV_PORT: z.coerce.number().int().default(3310),
  /** Must be set to run without a malware scanner outside development. */
  ALLOW_UNSCANNED_UPLOADS: bool,

  /** Secret for signing local-storage URLs and hashing session tokens. */
  SIGNING_SECRET: z.string().min(32).default("dev-only-signing-secret-change-me-0000"),
  /** Bearer token for /api/v1/admin. Admin routes are off when unset. */
  ADMIN_TOKEN: z.string().min(24).optional(),

  /** Anonymous quota per session per day. */
  QUOTA_JOBS_PER_DAY: z.coerce.number().int().positive().default(50),
  QUOTA_BYTES_PER_DAY: z.coerce
    .number()
    .int()
    .positive()
    .default(2 * 1024 ** 3),

  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(2),
  /** Run each job in a worker thread with memory/time limits ("thread"), or inline (tests). */
  WORKER_ISOLATION: z.enum(["thread", "inline"]).default("thread"),
  WORKER_SCRATCH_DIR: z.string().default(".data/scratch"),
  JOB_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(5 * 60 * 1000),
  JOB_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(3),
  JOB_MEMORY_MB: z.coerce.number().int().min(128).default(1536),
})

export type Config = z.infer<typeof schema>

/** Read and check configuration. Throws with every problem listed. */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const parsed = schema.safeParse(env)
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
    throw new Error(`Invalid configuration:\n  ${problems.join("\n  ")}`)
  }
  const config = parsed.data
  const problems: string[] = []
  const deployed = config.APP_ENV === "staging" || config.APP_ENV === "production"

  if (config.DATABASE_DRIVER === "mongodb" && !config.DATABASE_URL) {
    problems.push("DATABASE_URL is required when DATABASE_DRIVER=mongodb")
  }
  if (config.QUEUE_DRIVER === "mongodb" && config.DATABASE_DRIVER !== "mongodb") {
    problems.push("QUEUE_DRIVER=mongodb needs DATABASE_DRIVER=mongodb")
  }
  if (config.STORAGE_DRIVER === "s3" && !config.S3_BUCKET) {
    problems.push("S3_BUCKET is required when STORAGE_DRIVER=s3")
  }
  if (deployed) {
    if (config.DATABASE_DRIVER === "memory")
      problems.push(`DATABASE_DRIVER=memory isn't allowed in ${config.APP_ENV}`)
    if (config.QUEUE_DRIVER === "memory")
      problems.push(`QUEUE_DRIVER=memory isn't allowed in ${config.APP_ENV}`)
    if (config.STORAGE_DRIVER === "local")
      problems.push(`STORAGE_DRIVER=local isn't allowed in ${config.APP_ENV}`)
    if (config.SIGNING_SECRET.startsWith("dev-only")) problems.push("SIGNING_SECRET must be set")
    if (config.MALWARE_SCANNER === "none" && !config.ALLOW_UNSCANNED_UPLOADS) {
      problems.push(
        "MALWARE_SCANNER=clamav is required (or set ALLOW_UNSCANNED_UPLOADS=true knowingly)",
      )
    }
  }
  if (problems.length) throw new Error(`Invalid configuration:\n  ${problems.join("\n  ")}`)
  return config
}
