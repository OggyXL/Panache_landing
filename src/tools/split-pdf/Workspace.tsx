"use client"

import { PdfToolWorkspace } from "@/components/workspace/PdfToolWorkspace"
import type { ToolDef } from "../types"
import { splitPdfOptions } from "./schema"

export default function SplitPdfWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <PdfToolWorkspace
      tool={tool}
      actionLabel="Split PDF"
      defaults={splitPdfOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "mode",
          label: "What to do",
          choices: [
            { value: "extract", label: "Extract pages into one new PDF" },
            { value: "ranges", label: "One PDF for each range" },
            { value: "every", label: "Split every few pages" },
          ],
        },
        {
          type: "text",
          name: "pages",
          label: "Pages",
          placeholder: "1-3, 5, 8-",
          hint: "Separate pages and ranges with commas. “8-” means page 8 to the end.",
          visible: (v) => v.mode !== "every",
        },
        {
          type: "number",
          name: "every",
          label: "Pages per file",
          min: 1,
          max: 500,
          visible: (v) => v.mode === "every",
        },
      ]}
    />
  )
}
