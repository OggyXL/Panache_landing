import { z } from "zod"
import { FILE_STATES, JOB_STATUSES } from "./states"

/** Contracts for /api/v1 (docs/file-platform/05-api.md), shared by the API and the web client. */

const id = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/)
export const idempotencyKey = z
  .string()
  .min(8)
  .max(64)
  .regex(/^[\w-]+$/)

export const createSessionResponse = z.object({ token: z.string(), expiresAt: z.string() })

export const createUploadRequest = z.object({
  toolId: z.string().min(1).max(64),
  name: z.string().min(1).max(255),
  size: z.number().int().positive(),
  declaredMime: z.string().max(255).optional(),
  idempotencyKey,
})
export const createUploadResponse = z.object({
  fileId: id,
  uploadUrl: z.string(),
  method: z.literal("PUT"),
  headers: z.record(z.string(), z.string()),
  expiresAt: z.string(),
})

export const fileStatusResponse = z.object({
  fileId: id,
  state: z.enum(FILE_STATES),
  size: z.number(),
  error: z.object({ code: z.string(), message: z.string() }).optional(),
})

export const createJobRequest = z.object({
  toolId: z.string().min(1).max(64),
  inputFileIds: z.array(id).min(1).max(50),
  options: z.record(z.string(), z.unknown()).default({}),
  idempotencyKey,
})

export const jobResponse = z.object({
  jobId: id,
  toolId: z.string(),
  status: z.enum(JOB_STATUSES),
  progress: z.number().min(0).max(1).optional(),
  error: z.object({ code: z.string(), message: z.string() }).optional(),
  result: z
    .object({ files: z.array(z.object({ fileId: id, name: z.string(), size: z.number() })) })
    .optional(),
  expiresAt: z.string().optional(),
})

export const downloadRequest = z.object({ fileId: id })
export const downloadResponse = z.object({
  url: z.string(),
  expiresAt: z.string(),
  fileName: z.string(),
})

export const serverToolResponse = z.object({
  toolId: z.string(),
  enabled: z.boolean(),
  limits: z.object({
    maxBytes: z.number(),
    maxFiles: z.number(),
    maxPages: z.number().optional(),
    maxPixels: z.number().optional(),
  }),
})

export const errorResponse = z.object({
  error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }),
})

export type CreateUploadRequest = z.infer<typeof createUploadRequest>
export type CreateUploadResponse = z.infer<typeof createUploadResponse>
export type FileStatusResponse = z.infer<typeof fileStatusResponse>
export type CreateJobRequest = z.infer<typeof createJobRequest>
export type JobResponse = z.infer<typeof jobResponse>
export type DownloadResponse = z.infer<typeof downloadResponse>
export type ServerToolResponse = z.infer<typeof serverToolResponse>

// Accounts, history and billing (Phase 5)

export const email = z.string().trim().toLowerCase().email().max(254)
/** Length only here; the server also rejects common passwords. */
export const password = z.string().min(10).max(200)
const token = z.string().regex(/^[A-Za-z0-9_-]{20,100}$/)

export const registerRequest = z.object({ email, password })
export const loginRequest = z.object({ email, password: z.string().min(1).max(200) })
export const emailRequest = z.object({ email })
export const tokenRequest = z.object({ token })
export const resetPasswordRequest = z.object({ token, password })
export const changePasswordRequest = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: password,
})
export const deleteAccountRequest = z.object({ password: z.string().min(1).max(200) })
export const preferencesRequest = z.object({ keepHistory: z.boolean() })
export const checkoutRequest = z.object({
  planCode: z.literal("pro"),
  interval: z.enum(["month", "year"]).default("month"),
})
export const historyQuery = z.object({
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/)
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})

export const userView = z.object({
  id: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  plan: z.enum(["free", "pro"]),
  createdAt: z.string(),
  preferences: z.object({ keepHistory: z.boolean() }),
  billing: z.object({
    status: z.string().optional(),
    renewsAt: z.string().optional(),
    cancelAtPeriodEnd: z.boolean().optional(),
    manageable: z.boolean(),
  }),
})

export const usageResponse = z.object({
  plan: z.enum(["anonymous", "free", "pro"]),
  limits: z.object({ jobs: z.number(), bytes: z.number() }),
  used: z.object({ jobs: z.number(), bytes: z.number() }),
  resetAt: z.string(),
})

export const meResponse = z.object({ user: userView, usage: usageResponse })

export const historyItem = z.object({
  id: z.string(),
  toolId: z.string(),
  status: z.enum(["succeeded", "failed", "cancelled"]),
  fileCount: z.number(),
  inputBytes: z.number(),
  outputBytes: z.number(),
  durationMs: z.number().optional(),
  createdAt: z.string(),
})
export const historyResponse = z.object({
  items: z.array(historyItem),
  nextCursor: z.string().optional(),
})

export const plansResponse = z.object({
  plans: z.array(
    z.object({
      code: z.enum(["free", "pro"]),
      name: z.string(),
      paid: z.boolean(),
      available: z.boolean(),
      intervals: z.array(z.enum(["month", "year"])),
      quota: z.object({ jobsPerDay: z.number(), bytesPerDay: z.number() }),
      historyDays: z.number(),
      features: z.array(z.string()),
    }),
  ),
})

export type UserView = z.infer<typeof userView>
export type UsageResponse = z.infer<typeof usageResponse>
export type MeResponse = z.infer<typeof meResponse>
export type HistoryItem = z.infer<typeof historyItem>
export type HistoryResponse = z.infer<typeof historyResponse>
export type PlansResponse = z.infer<typeof plansResponse>
