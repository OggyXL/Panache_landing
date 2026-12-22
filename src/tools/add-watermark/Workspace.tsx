"use client"

import { PdfToolWorkspace } from "@/components/workspace/PdfToolWorkspace"
import type { ToolDef } from "../types"
import { addWatermarkOptions } from "./schema"

export default function AddWatermarkWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <PdfToolWorkspace
      tool={tool}
      actionLabel="Add watermark"
      defaults={addWatermarkOptions.parse({})}
      fields={[
        { type: "text", name: "text", label: "Watermark text", maxLength: 80 },
        {
          type: "select",
          name: "angle",
          label: "Direction",
          choices: [
            { value: "diagonal", label: "Diagonal" },
            { value: "horizontal", label: "Horizontal" },
          ],
        },
        {
          type: "select",
          name: "color",
          label: "Colour",
          choices: [
            { value: "gray", label: "Grey" },
            { value: "red", label: "Red" },
            { value: "blue", label: "Blue" },
          ],
        },
        {
          type: "range",
          name: "opacity",
          label: "Opacity",
          min: 0.05,
          max: 1,
          step: 0.05,
          format: (v) => `${Math.round(v * 100)}%`,
        },
        { type: "number", name: "fontSize", label: "Text size", unit: "pt", min: 12, max: 200 },
      ]}
    />
  )
}
