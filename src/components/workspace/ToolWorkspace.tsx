"use client"

import { Info } from "lucide-react"
import { acceptAttribute } from "@/tools/formats"
import { limitsHint } from "@/tools/limits"
import type { ToolDef } from "@/tools/types"
import { Dropzone } from "./Dropzone"
import { ErrorSummary } from "./ErrorSummary"
import { FileQueue } from "./FileQueue"
import { LiveRegion } from "./LiveRegion"
import { useFileQueue } from "./useFileQueue"

/**
 * Generic workspace for tools that aren't built yet: add files and check they're supported.
 * Built tools have their own workspace (src/tools/workspaces.ts).
 */
export function ToolWorkspace({ tool }: { tool: ToolDef }) {
  const queue = useFileQueue(tool)
  const available = tool.status === "live"

  return (
    <section className="workspace" aria-label={`${tool.name} workspace`}>
      {!available && (
        <p className="workspace-notice">
          <Info size={16} aria-hidden="true" />
          This tool is still being built. You can check that your files are supported, but
          processing isn’t available yet.
        </p>
      )}
      <Dropzone
        accept={acceptAttribute(tool.inputs)}
        multiple={tool.limits.maxFiles > 1}
        disabled={queue.full}
        hint={limitsHint(tool)}
        onFiles={queue.add}
      />
      <ErrorSummary errors={queue.errors} onDismiss={() => queue.setErrors([])} />
      <FileQueue items={queue.items} onRemove={queue.remove} />
      {queue.entries.length > 0 && (
        <div className="workspace-actions">
          <button type="button" className="button-primary" disabled>
            {available ? tool.name : "Available soon"}
          </button>
        </div>
      )}
      <LiveRegion message={queue.message} />
    </section>
  )
}
