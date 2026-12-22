"use client"

import dynamic from "next/dynamic"
import type { ComponentType } from "react"
import { ToolWorkspace } from "@/components/workspace/ToolWorkspace"
import type { ToolDef } from "./types"

/**
 * Each built tool's interactive workspace, by registry id, loaded on demand: a tool page
 * downloads only its own workspace code (PDF.js, pdf-lib and so on stay off other pages).
 * Tools without one get the generic file workspace, which checks files but can't process them.
 */
const TOOL_WORKSPACES: Record<string, ComponentType<{ tool: ToolDef }>> = {
  "add-page-numbers": dynamic(() => import("./add-page-numbers/Workspace")),
  "add-watermark": dynamic(() => import("./add-watermark/Workspace")),
  "compress-image": dynamic(() => import("./compress-image/Workspace")),
  "convert-image": dynamic(() => import("./convert-image/Workspace")),
  "crop-rotate-image": dynamic(() => import("./crop-rotate-image/Workspace")),
  "csv-to-tsv": dynamic(() => import("./csv-to-tsv/Workspace")),
  "images-to-pdf": dynamic(() => import("./images-to-pdf/Workspace")),
  "json-formatter": dynamic(() => import("./json-formatter/Workspace")),
  "json-to-yaml": dynamic(() => import("./json-to-yaml/Workspace")),
  "merge-pdf": dynamic(() => import("./merge-pdf/Workspace")),
  "organize-pdf": dynamic(() => import("./organize-pdf/Workspace")),
  "pdf-to-images": dynamic(() => import("./pdf-to-images/Workspace")),
  "resize-image": dynamic(() => import("./resize-image/Workspace")),
  "rotate-pdf": dynamic(() => import("./rotate-pdf/Workspace")),
  "split-pdf": dynamic(() => import("./split-pdf/Workspace")),
  "tsv-to-csv": dynamic(() => import("./tsv-to-csv/Workspace")),
  "yaml-to-json": dynamic(() => import("./yaml-to-json/Workspace")),
}

export function ToolWorkspaceFor({ tool }: { tool: ToolDef }) {
  const Workspace = TOOL_WORKSPACES[tool.id] ?? ToolWorkspace
  return <Workspace tool={tool} />
}
