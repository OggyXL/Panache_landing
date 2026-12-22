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
