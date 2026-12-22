"use client"

import { ImageToolWorkspace } from "@/components/workspace/ImageToolWorkspace"
import { backgroundField, qualityField } from "../image/fields"
import type { ToolDef } from "../types"
import { convertImageOptions } from "./schema"

export default function ConvertImageWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <ImageToolWorkspace
      tool={tool}
      actionLabel="Convert images"
      defaults={convertImageOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "format",
          label: "Convert to",
          choices: [
            { value: "jpeg", label: "JPEG (.jpg)" },
            { value: "png", label: "PNG" },
            { value: "webp", label: "WebP" },
          ],
        },
        qualityField,
        backgroundField,
      ]}
    />
  )
}
