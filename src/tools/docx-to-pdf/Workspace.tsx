"use client"

import { ServerToolWorkspace } from "@/components/workspace/ServerToolWorkspace"
import type { ToolDef } from "../types"

export default function Workspace({ tool }: { tool: ToolDef }) {
  return <ServerToolWorkspace tool={tool} actionLabel="Convert to PDF" />
}
