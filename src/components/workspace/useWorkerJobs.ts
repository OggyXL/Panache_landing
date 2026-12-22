"use client"

import { reportClientError } from "@/lib/telemetry/report-error"
import { useCallback, useEffect, useRef } from "react"

/**
 * Send jobs to a Web Worker and get each answer back as a promise. The worker starts on
 * first use and stops on unmount. `create` must call `new Worker(new URL("…", import.meta.url))`
 * with a literal path, so the bundler can find the worker file.
 */
export function useWorkerJobs<Request extends object, Result>(
  create: () => Worker,
  crashed: Result,
) {
  const workerRef = useRef<Worker | null>(null)
  const pending = useRef(new Map<number, (result: Result) => void>())
  const nextId = useRef(0)

  useEffect(() => {
    const jobs = pending.current
    return () => {
      workerRef.current?.terminate()
      workerRef.current = null
      jobs.clear()
    }
  }, [])

  return useCallback(
    (request: Request, transfer: Transferable[] = []) => {
      if (!workerRef.current) {
        const worker = create()
        worker.onmessage = (event: MessageEvent<{ id: number; result: Result }>) => {
          pending.current.get(event.data.id)?.(event.data.result)
          pending.current.delete(event.data.id)
        }
        worker.onerror = (event) => {
          reportClientError(new Error(`Worker crashed: ${event.message || "unknown"}`), "worker")
          for (const resolve of pending.current.values()) resolve(crashed)
          pending.current.clear()
          worker.terminate()
          workerRef.current = null
        }
        workerRef.current = worker
      }
      const id = nextId.current++
      return new Promise<Result>((resolve) => {
        pending.current.set(id, resolve)
        workerRef.current!.postMessage({ ...request, id }, transfer)
      })
    },
    // create and crashed are fixed per call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
}
