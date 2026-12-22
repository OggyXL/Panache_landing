"use client"

import type { ImageJob, ImageResult } from "@/tools/image/result"
import { useWorkerJobs } from "./useWorkerJobs"

const CRASHED: ImageResult = {
  ok: false,
  error:
    "The image tool stopped unexpectedly, probably because the image was too large. Try a smaller image.",
}

/** Run an image tool in the image Web Worker. */
export function useImageWorker() {
  return useWorkerJobs<ImageJob, ImageResult>(
    () => new Worker(new URL("../../workers/image.worker.ts", import.meta.url), { type: "module" }),
    CRASHED,
  )
}
