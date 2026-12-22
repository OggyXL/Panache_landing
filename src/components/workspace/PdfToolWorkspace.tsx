"use client"

import { ServerProcessing } from "./ServerProcessing"
import { useToolAnalytics } from "./useToolAnalytics"
import { useState, type ReactNode } from "react"
import { Play, RotateCcw } from "lucide-react"
import { acceptAttribute } from "@/tools/formats"
import { limitsHint } from "@/tools/limits"
import type { ToolDef } from "@/tools/types"
import { Dropzone } from "./Dropzone"
import { ErrorSummary } from "./ErrorSummary"
import { FileQueue } from "./FileQueue"
import { LiveRegion } from "./LiveRegion"
import { OptionsPanel, type OptionField, type OptionValues } from "./OptionsPanel"
import { Progress } from "./Progress"
import { ResultList, type ResultFile } from "./ResultList"
import { useFileQueue, type QueueEntry } from "./useFileQueue"
import { usePdfWorker } from "./usePdfWorker"

type PdfToolWorkspaceProps = {
  tool: ToolDef
  fields: OptionField[]
  defaults: OptionValues
  actionLabel: string
  /** Files can be put in order (merge, images to PDF). */
  reorderable?: boolean
  /** Extra options worked out by an editor (organize), merged over the form values. */
  extraOptions?: OptionValues | Record<string, unknown>
  /** Extra UI for the first file, e.g. the page organizer. */
  editor?: (entry: QueueEntry) => ReactNode
}

/** Workspace for PDF tools that run in the PDF worker (pdf-lib). */
export function PdfToolWorkspace({
  tool,
  fields,
  defaults,
  actionLabel,
  reorderable = false,
  extraOptions,
  editor,
}: PdfToolWorkspaceProps) {
  const queue = useFileQueue(tool)
  const runJob = usePdfWorker()
  const analytics = useToolAnalytics(tool.id)
  const [options, setOptions] = useState<OptionValues>(defaults)
  const [results, setResults] = useState<ResultFile[] | null>(null)
  const [running, setRunning] = useState(false)
  const multiple = tool.limits.maxFiles > 1
  const firstEntry = queue.entries.find((e) => e.checked)

  function addFiles(files: File[]) {
    setResults(null)
    queue.add(files, { replace: !multiple })
  }

  async function run() {
    const entries = queue.entries.filter((e) => e.checked)
    setRunning(true)
    setResults(null)
    queue.setErrors([])
    queue.setMessage("Working…")
    const inputs = await Promise.all(
      entries.map(async (e) => ({
        name: e.file.name,
        bytes: new Uint8Array(await e.file.arrayBuffer()),
      })),
    )
    const result = await runJob(
      { toolId: tool.id, inputs, options: { ...options, ...extraOptions }, limits: tool.limits },
      inputs.map((i) => i.bytes.buffer as ArrayBuffer),
    )
    setRunning(false)
    if (result.ok) {
      analytics.succeeded(inputs.length)
      setResults(
        result.files.map((f) => ({
          name: f.name,
          blob: new Blob([f.bytes as BlobPart], {
            type: f.name.endsWith(".pdf") ? "application/pdf" : "application/octet-stream",
          }),
        })),
      )
      queue.setMessage(`Done. ${result.note ?? ""}`.trim())
    } else {
      analytics.failed(result.error)
      queue.setErrors([result.error])
      queue.setMessage("There was a problem.")
    }
  }

  function startOver() {
    queue.clear()
    setResults(null)
    setOptions(defaults)
    queue.setMessage("Cleared. Add new files to start again.")
  }

  return (
    <section className="workspace" aria-label={`${tool.name} workspace`}>
      <Dropzone
        accept={acceptAttribute(tool.inputs)}
        multiple={multiple}
        disabled={running || (multiple && queue.full)}
        hint={limitsHint(tool)}
        onFiles={addFiles}
      />
      <ErrorSummary errors={queue.errors} onDismiss={() => queue.setErrors([])} />
      <FileQueue
        items={queue.items}
        onRemove={(id) => {
          setResults(null)
          queue.remove(id)
        }}
        onMove={reorderable ? queue.move : undefined}
        disabled={running}
      />
      {editor && firstEntry && editor(firstEntry)}
      <OptionsPanel fields={fields} values={options} onChange={setOptions} disabled={running} />
      {running && <Progress label="Working on your PDF" />}
      {results && <ResultList files={results} zipName={`${tool.slug}.zip`} />}
      {queue.needsServer && queue.ready && (
        <ServerProcessing
          tool={tool}
          entries={queue.entries}
          options={{ ...options, ...extraOptions }}
          actionLabel={actionLabel}
          onMessage={queue.setMessage}
        />
      )}
      {queue.entries.length > 0 && !queue.needsServer && (
        <div className="workspace-actions">
          {results && (
            <button type="button" className="button-secondary" onClick={startOver}>
              <RotateCcw size={16} aria-hidden="true" /> Start over
            </button>
          )}
          <button
            type="button"
            className="button-primary"
            onClick={() => void run()}
            disabled={running || !queue.ready}
          >
            <Play size={16} aria-hidden="true" /> {running ? "Working…" : actionLabel}
          </button>
        </div>
      )}
      <LiveRegion message={queue.message} />
    </section>
  )
}
