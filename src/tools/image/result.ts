import type { ImageFormat } from "./plan"

export type ImageJob = { toolId: string; file: File; options: unknown; maxPixels: number }

export type ImageResult =
  | { ok: true; blob: Blob; width: number; height: number; format: ImageFormat; suffix: string }
  | { ok: false; error: string }
