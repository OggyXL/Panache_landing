"use client"

import { ImageToolWorkspace } from "@/components/workspace/ImageToolWorkspace"
import { backgroundField, outputFormatField, qualityField } from "../image/fields"
import type { ToolDef } from "../types"
import { resizeImageOptions } from "./schema"

export default function ResizeImageWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <ImageToolWorkspace
      tool={tool}
      actionLabel="Resize images"
      defaults={resizeImageOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "mode",
          label: "Resize by",
          choices: [
            { value: "pixels", label: "Width and height" },
            { value: "percent", label: "Percentage" },
          ],
        },
        {
          type: "number",
          name: "width",
          label: "Width",
          unit: "px",
          min: 1,
          max: 20000,
          visible: (v) => v.mode === "pixels",
        },
        {
          type: "number",
          name: "height",
          label: "Height",
          unit: "px",
          min: 1,
          max: 20000,
          visible: (v) => v.mode === "pixels",
        },
        {
          type: "checkbox",
          name: "keepAspect",
          label: "Keep proportions",
          hint: "With both sizes set, the image fits inside them without stretching.",
          visible: (v) => v.mode === "pixels",
        },
        {
          type: "number",
          name: "percent",
          label: "Scale",
          unit: "%",
          min: 1,
          max: 1000,
          visible: (v) => v.mode === "percent",
        },
        outputFormatField,
        qualityField,
        backgroundField,
      ]}
    />
  )
}
