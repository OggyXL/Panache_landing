"use client"

import { PdfToolWorkspace } from "@/components/workspace/PdfToolWorkspace"
import type { ToolDef } from "../types"
import { addPageNumbersOptions } from "./schema"

export default function AddPageNumbersWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <PdfToolWorkspace
      tool={tool}
      actionLabel="Add page numbers"
      defaults={addPageNumbersOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "position",
          label: "Position",
          choices: [
            { value: "bottom-center", label: "Bottom centre" },
            { value: "bottom-right", label: "Bottom right" },
            { value: "bottom-left", label: "Bottom left" },
            { value: "top-center", label: "Top centre" },
            { value: "top-right", label: "Top right" },
            { value: "top-left", label: "Top left" },
          ],
        },
        {
          type: "select",
          name: "format",
          label: "Style",
          choices: [
            { value: "n", label: "1, 2, 3" },
            { value: "page-n", label: "Page 1, Page 2" },
            { value: "n-of-total", label: "1 of 10" },
          ],
        },
        { type: "number", name: "start", label: "First number", min: 0, max: 100000 },
        { type: "number", name: "fontSize", label: "Text size", unit: "pt", min: 6, max: 48 },
        { type: "checkbox", name: "skipFirst", label: "Don’t number the first page (cover)" },
      ]}
    />
  )
}
