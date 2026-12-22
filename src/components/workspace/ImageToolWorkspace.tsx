"use client"

import { ServerProcessing } from "./ServerProcessing"
import { useToolAnalytics } from "./useToolAnalytics"
import { useState, type ReactNode } from "react"
import { Download, FileArchive, Play, RotateCcw } from "lucide-react"
import { downloadBlob } from "@/lib/files/download"
import { replaceExtension } from "@/lib/files/filename"
import { formatBytes } from "@/lib/files/format-bytes"
import { makeZip } from "@/lib/files/zip"
import { acceptAttribute } from "@/tools/formats"
import { IMAGE_EXTENSION } from "@/tools/image/plan"
import { limitsHint } from "@/tools/limits"
import type { ToolDef } from "@/tools/types"
import { Dropzone } from "./Dropzone"
import { ErrorSummary } from "./ErrorSummary"
import { FileQueue } from "./FileQueue"
import { LiveRegion } from "./LiveRegion"
import { OptionsPanel, type OptionField, type OptionValues } from "./OptionsPanel"
import { Progress } from "./Progress"
import { useFileQueue, type QueueEntry } from "./useFileQueue"
import { useImageWorker } from "./useImageWorker"

type Output = {
  id: string
  name: string
  blob: Blob
  width: number
  height: number
  originalSize: number
}

type ImageToolWorkspaceProps = {
  tool: ToolDef
  fields: OptionField[]
  defaults: OptionValues
  actionLabel: string
  /** Show how the result compares with the original size (compress). */
  compareSizes?: boolean
  /** Extra UI above the options, e.g. the crop editor, for the first queued image. */
  editor?: (
    entry: QueueEntry,
    values: OptionValues,
    onChange: (values: OptionValues) => void,
  ) => ReactNode
}

/**
 * Workspace for image tools: add images, set options, process each one in a Web Worker,
 * then download them one by one or together as a ZIP.
 */
export function ImageToolWorkspace({
  tool,
  fields,
  defaults,
  actionLabel,
  compareSizes = false,
  editor,
}: ImageToolWorkspaceProps) {
  const queue = useFileQueue(tool)
  const runJob = useImageWorker()
  const analytics = useToolAnalytics(tool.id)
  const [options, setOptions] = useState<OptionValues>(defaults)
  const [outputs, setOutputs] = useState<Output[] | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  const multiple = tool.limits.maxFiles > 1
  const running = progress !== null
  const firstEntry = queue.entries.find((e) => e.checked)

  function addFiles(files: File[]) {
    setOutputs(null)
    queue.add(files, { replace: !multiple })
  }

  async function run() {
    const entries = queue.entries.filter((e) => e.checked)
    if (entries.length === 0) return
    setOutputs(null)
    queue.setErrors([])
    setProgress({ done: 0, total: entries.length })
    queue.setMessage(`Processing ${entries.length} ${entries.length === 1 ? "image" : "images"}…`)

    const done: Output[] = []
    const failed: string[] = []
    for (const [index, entry] of entries.entries()) {
      const result = await runJob({
        toolId: tool.id,
        file: entry.file,
        options,
        maxPixels: tool.limits.maxPixels ?? 50_000_000,
      })
      if (result.ok) {
        const stem = replaceExtension(entry.file.name, "").replace(/\.$/, "")
        done.push({
          id: entry.id,
          name: replaceExtension(`${stem}${result.suffix}.x`, IMAGE_EXTENSION[result.format]),
          blob: result.blob,
          width: result.width,
          height: result.height,
          originalSize: entry.file.size,
        })
      } else {
        failed.push(`${entry.file.name}: ${result.error}`)
      }
      setProgress({ done: index + 1, total: entries.length })
    }

    setProgress(null)
    setOutputs(done)
    queue.setErrors(failed)
    if (done.length > 0) analytics.succeeded(done.length)
    if (failed.length > 0) analytics.failed(failed[0])
    queue.setMessage(
      done.length === 0
        ? "No images could be processed."
        : `${done.length} ${done.length === 1 ? "image is" : "images are"} ready to download.`,
    )
  }

  async function downloadAll() {
    if (!outputs) return
    const files = await Promise.all(
      outputs.map(async (o) => ({
        name: o.name,
        data: new Uint8Array(await o.blob.arrayBuffer()),
      })),
    )
    const zip = makeZip(files)
    downloadBlob(new Blob([zip as BlobPart], { type: "application/zip" }), `${tool.slug}.zip`)
  }

  function startOver() {
    queue.clear()
    setOutputs(null)
    setOptions(defaults)
    queue.setMessage("Cleared. Add new images to start again.")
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
          setOutputs(null)
          queue.remove(id)
        }}
        disabled={running}
      />
      {editor && firstEntry && editor(firstEntry, options, setOptions)}
      <OptionsPanel fields={fields} values={options} onChange={setOptions} disabled={running} />

      {progress && (
        <Progress
          label={`Processing ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`}
          value={progress.done / progress.total}
        />
      )}

      {outputs && outputs.length > 0 && (
        <section className="result-list" aria-labelledby="results-heading">
          <h2 id="results-heading" className="workspace-subheading">
            {outputs.length === 1 ? "Your image is ready" : `${outputs.length} images are ready`}
          </h2>
          <ul>
            {outputs.map((output) => {
              const change = output.blob.size / output.originalSize - 1
              return (
                <li key={output.id}>
                  <span className="file-queue-copy">
                    <strong>{output.name}</strong>
                    <small>
                      {output.width} × {output.height} · {formatBytes(output.blob.size)}
                      {compareSizes &&
                        (change < 0
                          ? ` · ${Math.round(-change * 100)}% smaller`
                          : " · not smaller than the original, so keep the original")}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => downloadBlob(output.blob, output.name)}
                    aria-label={`Download ${output.name}`}
                  >
                    <Download size={16} aria-hidden="true" /> Download
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {queue.needsServer && queue.ready && (
        <ServerProcessing
          tool={tool}
          entries={queue.entries}
          options={options}
          actionLabel={actionLabel}
          onMessage={queue.setMessage}
        />
      )}
      {queue.entries.length > 0 && !queue.needsServer && (
        <div className="workspace-actions">
          {outputs && outputs.length > 1 && (
            <button type="button" className="button-secondary" onClick={() => void downloadAll()}>
              <FileArchive size={16} aria-hidden="true" /> Download all (ZIP)
            </button>
          )}
          {outputs && (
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
