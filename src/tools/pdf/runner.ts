import type { z } from "zod"
import { addPageNumbers } from "../add-page-numbers/process"
import { addPageNumbersOptions } from "../add-page-numbers/schema"
import { addWatermark } from "../add-watermark/process"
import { addWatermarkOptions } from "../add-watermark/schema"
import { imagesToPdf } from "../images-to-pdf/process"
import { imagesToPdfOptions } from "../images-to-pdf/schema"
import { mergePdf } from "../merge-pdf/process"
import { mergePdfOptions } from "../merge-pdf/schema"
import { organizePdf } from "../organize-pdf/process"
import { organizePdfOptions } from "../organize-pdf/schema"
import { rotatePdf } from "../rotate-pdf/process"
import { rotatePdfOptions } from "../rotate-pdf/schema"
import { splitPdf } from "../split-pdf/process"
import { splitPdfOptions } from "../split-pdf/schema"
import type { ToolLimits } from "../types"
import type { PdfInput, PdfResult } from "./result"

type Process = (inputs: PdfInput[], options: never, limits: ToolLimits) => Promise<PdfResult>

const PDF_TOOLS: Record<string, { schema: z.ZodType; process: Process }> = {
  "merge-pdf": { schema: mergePdfOptions, process: mergePdf as Process },
  "split-pdf": { schema: splitPdfOptions, process: splitPdf as Process },
  "organize-pdf": { schema: organizePdfOptions, process: organizePdf as Process },
  "rotate-pdf": { schema: rotatePdfOptions, process: rotatePdf as Process },
  "add-page-numbers": { schema: addPageNumbersOptions, process: addPageNumbers as Process },
  "add-watermark": { schema: addWatermarkOptions, process: addWatermark as Process },
  "images-to-pdf": { schema: imagesToPdfOptions, process: imagesToPdf as Process },
}

/** Validate options, then run. Never throws. */
export async function runPdfTool(
  toolId: string,
  inputs: PdfInput[],
  options: unknown,
  limits: ToolLimits,
): Promise<PdfResult> {
  const tool = PDF_TOOLS[toolId]
  if (!tool) return { ok: false, error: `Unknown tool: ${toolId}` }
  const parsed = tool.schema.safeParse(options ?? {})
  if (!parsed.success) return { ok: false, error: "Those options aren't valid." }
  try {
    return await tool.process(inputs, parsed.data as never, limits)
  } catch {
    return {
      ok: false,
      error:
        "Something went wrong while processing the PDF. It may use features this tool can’t handle.",
    }
  }
}
