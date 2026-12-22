import { parentPort, Worker, workerData } from "node:worker_threads"
import { AppError, isAppError, type ErrorCode } from "@filemora/shared"
import type { ToolLimits } from "../tools"

export type ProcessorInput = {
  toolId: string
  options: Record<string, unknown>
  inputs: { path: string; name: string; format: string }[]
  /** Write outputs here only. */
  outDir: string
  limits: ToolLimits
  /** Wall-clock budget. Processors that start child processes must stop them within it. */
  timeoutMs?: number
}

export type ProcessorOutput = {
  outputs: { path: string; name: string; format: string; contentType: string }[]
}

/**
 * A processor turns input files into output files. It must validate its own output (reopen
 * it) before returning, and throw AppError with a stable code for bad input.
 */
export type Processor = (input: ProcessorInput) => Promise<ProcessorOutput>

type ThreadReply =
  { ok: true; result: ProcessorOutput } | { ok: false; code: ErrorCode; message?: string }

/** Entry point of a processor thread: run once with workerData, post the outcome, exit. */
export function runThread(processor: Processor) {
  if (!parentPort) throw new Error("runThread must run inside a worker thread")
  const port = parentPort
  processor(workerData as ProcessorInput)
    .then((result) => port.postMessage({ ok: true, result } satisfies ThreadReply))
    .catch((error) =>
      port.postMessage(
        (isAppError(error)
          ? { ok: false, code: error.code, message: error.message }
          : { ok: false, code: "PROCESSOR_FAILED" }) satisfies ThreadReply,
      ),
    )
}

/**
 * Run a processor in a separate thread with a heap limit and a wall-clock timeout. The thread
 * is terminated on timeout, so CPU-bound work can't hang the worker.
 */
export function runIsolated(
  entry: URL,
  input: ProcessorInput,
  { timeoutMs, memoryMb }: { timeoutMs: number; memoryMb: number },
): Promise<ProcessorOutput> {
  return new Promise((resolve, reject) => {
    const thread = new Worker(entry, {
      workerData: input,
      resourceLimits: { maxOldGenerationSizeMb: memoryMb, maxYoungGenerationSizeMb: 64 },
    })
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn()
      void thread.terminate()
    }
    const timer = setTimeout(
      () => finish(() => reject(new AppError("PROCESSOR_TIMEOUT"))),
      timeoutMs,
    )
    thread.on("message", (reply: ThreadReply) =>
      finish(() =>
        reply.ok ? resolve(reply.result) : reject(new AppError(reply.code, reply.message)),
      ),
    )
    thread.on("error", (error) =>
      finish(() =>
        reject(
          new AppError(
            (error as { code?: string }).code === "ERR_WORKER_OUT_OF_MEMORY"
              ? "LIMIT_EXCEEDED"
              : "PROCESSOR_FAILED",
            (error as { code?: string }).code === "ERR_WORKER_OUT_OF_MEMORY"
              ? "The file needs more memory than this tool allows."
              : undefined,
          ),
        ),
      ),
    )
    thread.on("exit", (code) =>
      finish(() => reject(new AppError("PROCESSOR_FAILED", `Processor exited (${code})`))),
    )
  })
}

/** Inline execution with a timeout, for tests and debugging. Can't stop CPU-bound work. */
export function runInline(
  processor: Processor,
  input: ProcessorInput,
  timeoutMs: number,
): Promise<ProcessorOutput> {
  return Promise.race([
    processor(input),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new AppError("PROCESSOR_TIMEOUT")), timeoutMs),
    ),
  ])
}
