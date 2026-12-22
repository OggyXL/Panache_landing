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

  /**
   * Optional accounts (Phase 5). Defaults to on in development and test, off when deployed
   * until email is configured.
   */
  ACCOUNTS_ENABLED: z.enum(["true", "false", "1", "0", ""]).optional(),
  /** Public address of the website, for links in emails and checkout return pages. */
  WEB_PUBLIC_URL: z.string().url().default("http://localhost:3000"),
  /** Account sessions (HttpOnly cookie). */
  ACCOUNT_SESSION_DAYS: z.coerce.number().int().min(1).max(90).default(30),

  /** "log" prints emails (development only); "smtp" sends them. */
  EMAIL_DRIVER: z.enum(["log", "smtp"]).default("log"),
  /** smtp(s)://user:pass@host:port of any provider (Postmark, SES, Resend, Mailgun...). */
  SMTP_URL: z.string().optional(),
  EMAIL_FROM: z.string().default("Filemora <no-reply@localhost>"),

  /** Paid plans. "none" keeps everyone on the free plan. */
  BILLING_PROVIDER: z.enum(["none", "stripe"]).default("none"),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  /** Stripe price IDs for the Pro plan (price_...). At least the monthly one. */
  STRIPE_PRICE_PRO_MONTH: z.string().optional(),
  STRIPE_PRICE_PRO_YEAR: z.string().optional(),
  /** Only for tests against a fake Stripe. */
  STRIPE_API_BASE: z.string().url().default("https://api.stripe.com"),

  /**
   * Office conversion (Phase 6): turn on only where the office worker (LibreOffice) runs.
   * The admin kill switch can still turn single tools off.
   */
  OFFICE_TOOLS_ENABLED: bool,
  /** The LibreOffice binary. */
  LIBREOFFICE_PATH: z.string().default("soffice"),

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

export type Config = Omit<z.infer<typeof schema>, "ACCOUNTS_ENABLED"> & {
  ACCOUNTS_ENABLED: boolean
}

/** Read and check configuration. Throws with every problem listed. */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const parsed = schema.safeParse(env)
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
    throw new Error(`Invalid configuration:\n  ${problems.join("\n  ")}`)
  }
  const deployed = parsed.data.APP_ENV === "staging" || parsed.data.APP_ENV === "production"
  const accounts = parsed.data.ACCOUNTS_ENABLED
  const config: Config = {
    ...parsed.data,
    ACCOUNTS_ENABLED: accounts ? accounts === "true" || accounts === "1" : !deployed,
  }
  const problems: string[] = []

  if (config.DATABASE_DRIVER === "mongodb" && !config.DATABASE_URL) {
    problems.push("DATABASE_URL is required when DATABASE_DRIVER=mongodb")
  }
  if (config.QUEUE_DRIVER === "mongodb" && config.DATABASE_DRIVER !== "mongodb") {
    problems.push("QUEUE_DRIVER=mongodb needs DATABASE_DRIVER=mongodb")
  }
  if (config.STORAGE_DRIVER === "s3" && !config.S3_BUCKET) {
    problems.push("S3_BUCKET is required when STORAGE_DRIVER=s3")
  }
  if (config.EMAIL_DRIVER === "smtp" && !config.SMTP_URL) {
    problems.push("SMTP_URL is required when EMAIL_DRIVER=smtp")
  }
  if (config.BILLING_PROVIDER === "stripe") {
    if (!config.STRIPE_SECRET_KEY) problems.push("STRIPE_SECRET_KEY is required for Stripe")
    if (!config.STRIPE_WEBHOOK_SECRET) problems.push("STRIPE_WEBHOOK_SECRET is required for Stripe")
    if (!config.STRIPE_PRICE_PRO_MONTH)
      problems.push("STRIPE_PRICE_PRO_MONTH is required for Stripe")
    if (!config.ACCOUNTS_ENABLED) problems.push("BILLING_PROVIDER=stripe needs ACCOUNTS_ENABLED")
  }
  if (deployed) {
    if (config.ACCOUNTS_ENABLED && config.EMAIL_DRIVER === "log")
      problems.push("Accounts need EMAIL_DRIVER=smtp outside development")
    if (config.STRIPE_API_BASE !== "https://api.stripe.com")
      problems.push("STRIPE_API_BASE can only be changed in development and test")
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
