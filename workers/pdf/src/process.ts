import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { PDFDocument } from "pdf-lib"
import { AppError, type ErrorCode } from "@filemora/shared"
import type { Processor } from "@filemora/server"
import { safeFilename } from "../../../src/lib/files/filename"
import { runPdfTool } from "../../../src/tools/pdf/runner"

/** Map the browser processors' messages to stable codes. */
export function codeFor(message: string): ErrorCode {
  if (/password-protected|encrypted/i.test(message)) return "ENCRYPTED_FILE"
  if (/handles up to|more than \d+ pages|megapixel/i.test(message)) return "LIMIT_EXCEEDED"
  if (/couldn.t be (opened|read)|damaged|isn.t a JPEG|has no pages/i.test(message))
    return "INVALID_FILE"
  if (
    /options aren.t valid|Enter the pages|doesn.t exist|goes backwards|isn.t a page|Keep at least|at least two|can.t be used/i.test(
      message,
    )
  ) {
    return "VALIDATION_FAILED"
  }
  return "PROCESSOR_FAILED"
}

/**
 * PDF jobs on the server: the same pdf-lib processors as the browser (src/tools/pdf), with the
 * larger server limits. Every output is reopened before the job can succeed.
 */
export const processPdf: Processor = async ({ toolId, options, inputs, outDir, limits }) => {
  const files = await Promise.all(
    inputs.map(async (input) => ({
      name: input.name,
      bytes: new Uint8Array(await readFile(input.path)),
    })),
  )
  const result = await runPdfTool(toolId, files, options, limits)
  if (!result.ok) throw new AppError(codeFor(result.error), result.error)

  const outputs = []
  for (const [i, file] of result.files.entries()) {
    const isPdf = file.name.toLowerCase().endsWith(".pdf")
    if (isPdf) {
      try {
        await PDFDocument.load(file.bytes, { updateMetadata: false })
      } catch {
        throw new AppError("OUTPUT_INVALID")
      }
    }
    const target = path.join(outDir, `${i}`)
    await writeFile(target, file.bytes)
    outputs.push({
      path: target,
      name: safeFilename(file.name),
      format: isPdf ? "pdf" : "zip",
      contentType: isPdf ? "application/pdf" : "application/zip",
    })
  }
  return { outputs }
}
