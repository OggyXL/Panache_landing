"use client"

import { PdfToolWorkspace } from "@/components/workspace/PdfToolWorkspace"
import type { ToolDef } from "../types"
import { rotatePdfOptions } from "./schema"

export default function RotatePdfWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <PdfToolWorkspace
      tool={tool}
      actionLabel="Rotate PDF"
      defaults={rotatePdfOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "angle",
          label: "Turn",
          choices: [
            { value: "90", label: "90° clockwise" },
            { value: "180", label: "180° (upside down)" },
            { value: "270", label: "90° anticlockwise" },
          ],
        },
        {
          type: "select",
          name: "which",
          label: "Pages to turn",
          choices: [
            { value: "all", label: "All pages" },
            { value: "pages", label: "Choose pages" },
          ],
        },
        {
          type: "text",
          name: "pages",
          label: "Page numbers",
          placeholder: "2, 4-6",
          visible: (v) => v.which === "pages",
        },
      ]}
    />
  )
}
