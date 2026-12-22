"use client"

import { CsvExportWorkspace } from "../office/CsvExportWorkspace"
import type { ToolDef } from "../types"

export default function Workspace({ tool }: { tool: ToolDef }) {
  return <CsvExportWorkspace tool={tool} />
}
