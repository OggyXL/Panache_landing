import type { z } from "zod"
import type { Size } from "@/lib/images/dimensions"
import { planCompress } from "../compress-image/process"
import { compressImageOptions } from "../compress-image/schema"
import { planConvert } from "../convert-image/process"
import { convertImageOptions } from "../convert-image/schema"
import { planCropRotate } from "../crop-rotate-image/process"
import { cropRotateImageOptions } from "../crop-rotate-image/schema"
import { planResize } from "../resize-image/process"
import { resizeImageOptions } from "../resize-image/schema"
import type { ImageFormat, PlanResult } from "./plan"

type Planner = (options: never, source: Size, input: ImageFormat, maxPixels: number) => PlanResult

const IMAGE_TOOLS: Record<string, { schema: z.ZodType; plan: Planner }> = {
  "convert-image": { schema: convertImageOptions, plan: planConvert as Planner },
  "resize-image": { schema: resizeImageOptions, plan: planResize as Planner },
  "crop-rotate-image": { schema: cropRotateImageOptions, plan: planCropRotate as Planner },
  "compress-image": { schema: compressImageOptions, plan: planCompress as Planner },
}

/** Validate options and work out exactly what to draw. Never throws. */
export function planImageTool(
  toolId: string,
  options: unknown,
  source: Size,
  input: ImageFormat,
  maxPixels: number,
): PlanResult {
  const tool = IMAGE_TOOLS[toolId]
  if (!tool) return { ok: false, error: `Unknown tool: ${toolId}` }
  const parsed = tool.schema.safeParse(options ?? {})
  if (!parsed.success) return { ok: false, error: "Those options aren't valid." }
  return tool.plan(parsed.data as never, source, input, maxPixels)
}
