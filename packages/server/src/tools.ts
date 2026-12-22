import { z } from "zod"
import { compressImageOptions } from "../../../src/tools/compress-image/schema"
import { convertImageOptions } from "../../../src/tools/convert-image/schema"
import { cropRotateImageOptions } from "../../../src/tools/crop-rotate-image/schema"
import { resizeImageOptions } from "../../../src/tools/resize-image/schema"
import { addPageNumbersOptions } from "../../../src/tools/add-page-numbers/schema"
import { addWatermarkOptions } from "../../../src/tools/add-watermark/schema"
import { imagesToPdfOptions } from "../../../src/tools/images-to-pdf/schema"
import { mergePdfOptions } from "../../../src/tools/merge-pdf/schema"
import { organizePdfOptions } from "../../../src/tools/organize-pdf/schema"
import { rotatePdfOptions } from "../../../src/tools/rotate-pdf/schema"
import { splitPdfOptions } from "../../../src/tools/split-pdf/schema"
import { officeToPdfOptions, spreadsheetToCsvOptions } from "../../../src/tools/office/schema"
import { getToolById, TOOLS } from "../../../src/tools/registry"
import type { FileFormat, ToolLimits } from "../../../src/tools/types"
import type { Config } from "./config"
import type { QueueName } from "./queue/types"
import type { MetadataStore } from "./store/types"

export type { ToolLimits }

/** The server adds AVIF and TIFF output, which browsers can't encode. */
const serverFormat = z.enum(["jpeg", "png", "webp", "avif", "tiff"])
const serverOutput = z.enum(["same", "jpeg", "png", "webp", "avif", "tiff"]).default("same")

const SCHEMAS: Record<string, { queue: QueueName; schema: z.ZodType }> = {
  "convert-image": {
    queue: "image",
    schema: convertImageOptions.extend({ format: serverFormat.default("jpeg") }),
  },
  "resize-image": { queue: "image", schema: resizeImageOptions.extend({ format: serverOutput }) },
  "crop-rotate-image": {
    queue: "image",
    schema: cropRotateImageOptions.extend({ format: serverOutput }),
  },
  "compress-image": {
    queue: "image",
    schema: compressImageOptions.extend({
      format: z.enum(["same", "jpeg", "webp", "avif"]).default("same"),
    }),
  },
  "merge-pdf": { queue: "pdf", schema: mergePdfOptions },
  "split-pdf": { queue: "pdf", schema: splitPdfOptions },
  "organize-pdf": { queue: "pdf", schema: organizePdfOptions },
  "rotate-pdf": { queue: "pdf", schema: rotatePdfOptions },
  "add-page-numbers": { queue: "pdf", schema: addPageNumbersOptions },
  "add-watermark": { queue: "pdf", schema: addWatermarkOptions },
  "images-to-pdf": { queue: "pdf", schema: imagesToPdfOptions },
  // Office conversion (Phase 6): LibreOffice in the office worker.
  "docx-to-pdf": { queue: "office", schema: officeToPdfOptions },
  "odt-to-pdf": { queue: "office", schema: officeToPdfOptions },
  "pptx-to-pdf": { queue: "office", schema: officeToPdfOptions },
  "odp-to-pdf": { queue: "office", schema: officeToPdfOptions },
  "xlsx-to-pdf": { queue: "office", schema: officeToPdfOptions },
  "ods-to-pdf": { queue: "office", schema: officeToPdfOptions },
  "xlsx-to-csv": { queue: "office", schema: spreadsheetToCsvOptions },
  "ods-to-csv": { queue: "office", schema: spreadsheetToCsvOptions },
}

export type ServerTool = {
  toolId: string
  queue: QueueName
  schema: z.ZodType
  inputs: FileFormat[]
  limits: ToolLimits
}

/**
 * Tools the server can run: with server limits and a schema here, and either live in the
 * registry or server-only (office tools, whose web pages go live by the site's own setting;
 * the API turns them on with OFFICE_TOOLS_ENABLED).
 */
export const SERVER_TOOLS: ServerTool[] = TOOLS.filter(
  (t) => (t.status === "live" || t.processing === "server") && t.server && SCHEMAS[t.id],
).map((t) => ({
  toolId: t.id,
  queue: SCHEMAS[t.id].queue,
  schema: SCHEMAS[t.id].schema,
  inputs: t.inputs,
  limits: t.server!,
}))

export type EffectiveTool = ServerTool & { enabled: boolean }

/**
 * A tool with any admin override applied (kill switch and limit changes, no deploy needed).
 * Office tools are off unless the deployment runs the office worker (OFFICE_TOOLS_ENABLED).
 */
export async function effectiveTool(
  services: { store: MetadataStore; config: Pick<Config, "OFFICE_TOOLS_ENABLED"> },
  toolId: string,
): Promise<EffectiveTool | null> {
  const tool = SERVER_TOOLS.find((t) => t.toolId === toolId)
  if (!tool) return null
  const available = tool.queue !== "office" || services.config.OFFICE_TOOLS_ENABLED
  const override = await services.store.getToolOverride(toolId)
  return {
    ...tool,
    enabled: available && (override ? override.enabled : true),
    // Overrides can only lower limits, never raise them past the tested maximum.
    limits: Object.fromEntries(
      Object.entries(tool.limits).map(([key, max]) => {
        const value = override?.limits?.[key as keyof ToolLimits]
        return [key, typeof value === "number" ? Math.min(value, max as number) : max]
      }),
    ) as ToolLimits,
  }
}

export function toolName(toolId: string): string {
  return getToolById(toolId)?.name ?? toolId
}
