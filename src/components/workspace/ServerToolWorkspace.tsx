"use client"

import { useState } from "react"
import { acceptAttribute } from "@/tools/formats"
import { limitsHint } from "@/tools/limits"
import type { ToolDef } from "@/tools/types"
import { Dropzone } from "./Dropzone"
import { ErrorSummary } from "./ErrorSummary"
import { FileQueue } from "./FileQueue"
import { LiveRegion } from "./LiveRegion"
import { OptionsPanel, type OptionField, type OptionValues } from "./OptionsPanel"
import { ServerProcessing } from "./ServerProcessing"
import { useFileQueue } from "./useFileQueue"

type ServerToolWorkspaceProps = {
  tool: ToolDef
  actionLabel: string
  fields?: OptionField[]
  defaults?: OptionValues
}

/**
 * Workspace for tools that always run on our servers (office conversion, Phase 6): files are
 * checked in the browser first, and nothing is uploaded until the visitor agrees.
 */
export function ServerToolWorkspace({
  tool,
  actionLabel,
  fields = [],
  defaults = {},
}: ServerToolWorkspaceProps) {
  const queue = useFileQueue(tool)
  const [options, setOptions] = useState<OptionValues>(defaults)
  const multiple = tool.limits.maxFiles > 1
  // A new selection starts a new run, so a finished result never sits next to other files.
  const [generation, setGeneration] = useState(0)

  return (
    <section className="workspace" aria-label={`${tool.name} workspace`}>
      <Dropzone
        accept={acceptAttribute(tool.inputs)}
        multiple={multiple}
        disabled={multiple && queue.full}
        hint={limitsHint(tool)}
        onFiles={(files) => {
          setGeneration((g) => g + 1)
          queue.add(files, { replace: !multiple })
        }}
      />
      <ErrorSummary errors={queue.errors} onDismiss={() => queue.setErrors([])} />
      <FileQueue
        items={queue.items}
        onRemove={(id) => {
          setGeneration((g) => g + 1)
          queue.remove(id)
        }}
      />
      {fields.length > 0 && <OptionsPanel fields={fields} values={options} onChange={setOptions} />}
      {queue.ready && (
        <ServerProcessing
          key={generation}
          serverOnly
          tool={tool}
          entries={queue.entries}
          options={options}
          actionLabel={actionLabel}
          onMessage={queue.setMessage}
        />
      )}
      <LiveRegion message={queue.message} />
    </section>
  )
}
