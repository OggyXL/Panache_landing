"use client"

import { PdfToolWorkspace } from "@/components/workspace/PdfToolWorkspace"
import type { ToolDef } from "../types"

export default function MergePdfWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <PdfToolWorkspace tool={tool} actionLabel="Merge PDFs" reorderable defaults={{}} fields={[]} />
  )
}
