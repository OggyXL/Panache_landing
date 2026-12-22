"use client"

import { PdfToolWorkspace } from "@/components/workspace/PdfToolWorkspace"
import type { ToolDef } from "../types"
import { imagesToPdfOptions } from "./schema"

export default function ImagesToPdfWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <PdfToolWorkspace
      tool={tool}
      actionLabel="Create PDF"
      reorderable
      defaults={imagesToPdfOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "pageSize",
          label: "Page size",
          choices: [
            { value: "a4", label: "A4" },
            { value: "letter", label: "US Letter" },
            { value: "fit", label: "Same as each image" },
          ],
        },
        {
          type: "select",
          name: "orientation",
          label: "Orientation",
          choices: [
            { value: "auto", label: "Match each image" },
            { value: "portrait", label: "Portrait" },
            { value: "landscape", label: "Landscape" },
          ],
          visible: (v) => v.pageSize !== "fit",
        },
        {
          type: "select",
          name: "margin",
          label: "Margin",
          choices: [
            { value: "none", label: "None" },
            { value: "small", label: "Small" },
            { value: "large", label: "Large" },
          ],
        },
      ]}
    />
  )
}
