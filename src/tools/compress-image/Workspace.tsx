"use client"

import { ImageToolWorkspace } from "@/components/workspace/ImageToolWorkspace"
import type { ToolDef } from "../types"
import { compressImageOptions } from "./schema"

export default function CompressImageWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <ImageToolWorkspace
      tool={tool}
      actionLabel="Compress images"
      compareSizes
      defaults={compressImageOptions.parse({})}
      fields={[
        {
          type: "range",
          name: "quality",
          label: "Quality",
          min: 0.1,
          max: 0.95,
          step: 0.05,
          format: (v) => `${Math.round(v * 100)}%`,
          hint: "Around 70–80% usually looks the same as the original at a fraction of the size.",
        },
        {
          type: "select",
          name: "format",
          label: "Save as",
          choices: [
            { value: "same", label: "Same as the original" },
            { value: "jpeg", label: "JPEG" },
            { value: "webp", label: "WebP (usually smaller)" },
          ],
        },
        {
          type: "number",
          name: "maxSide",
          label: "Longest side at most",
          unit: "px",
          min: 1,
          max: 20000,
          hint: "Optional. Shrinking large photos saves the most space.",
        },
      ]}
    />
  )
}
