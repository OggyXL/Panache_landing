import { z } from "zod"

export const imageFormat = z.enum(["jpeg", "png", "webp"])
export const outputChoice = z.enum(["same", "jpeg", "png", "webp"]).default("same")
export const quality = z.coerce.number().min(0.1).max(1).default(0.9)
export const background = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .default("#ffffff")
/** Whole pixels; 0 means "not set". */
export const pixels = z.coerce.number().int().min(0).max(100_000).default(0)
