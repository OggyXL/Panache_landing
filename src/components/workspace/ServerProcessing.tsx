"use client"

import { useState } from "react"
import { Download, Play, Server, Trash2 } from "lucide-react"
import { ApiError, deleteFiles, downloadLink, runJob, uploadFile } from "@/lib/api/client"
import { formatBytes } from "@/lib/files/format-bytes"
import type { ToolDef } from "@/tools/types"
import { ErrorSummary } from "./ErrorSummary"
import { Progress } from "./Progress"
import type { QueueEntry } from "./useFileQueue"
import { useToolAnalytics } from "./useToolAnalytics"

type ServerProcessingProps = {
  tool: ToolDef
  entries: QueueEntry[]
  options: Record<string, unknown>
  actionLabel: string
  onMessage: (message: string) => void
  /** The tool always runs on the server (office conversion), not only for large files. */
  serverOnly?: boolean
}

type Stage =
  { kind: "idle" } | { kind: "uploading"; loaded: number; total: number } | { kind: "working" }
type Result = {
  jobId: string
  files: { fileId: string; name: string; size: number }[]
  uploaded: string[]
}

/**
 * Processing on our servers, for files too large for the browser. Nothing is uploaded until
 * the visitor agrees; results are deleted automatically after 24 hours, or at once on request.
 */
export function ServerProcessing({
  tool,
  entries,
  options,
  actionLabel,
  onMessage,
  serverOnly = false,
}: ServerProcessingProps) {
  const analytics = useToolAnalytics(tool.id)
  const [consent, setConsent] = useState(false)
  const [stage, setStage] = useState<Stage>({ kind: "idle" })
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const total = entries.reduce((sum, e) => sum + e.file.size, 0)
  const busy = stage.kind !== "idle"

  async function run() {
    setError(null)
    setResult(null)
    const uploaded: string[] = []
    try {
      let done = 0
      for (const entry of entries) {
        setStage({ kind: "uploading", loaded: done, total })
        const id = await uploadFile(tool.id, entry.file, (loaded) =>
          setStage({ kind: "uploading", loaded: done + loaded, total }),
        )
        uploaded.push(id)
        done += entry.file.size
      }
      setStage({ kind: "working" })
      onMessage("Uploaded. Processing on our servers…")
      const job = await runJob(tool.id, uploaded, options, () => {})
      const files = job.result?.files ?? []
      setResult({ jobId: job.jobId, files, uploaded })
      analytics.succeeded(entries.length)
      onMessage(
        `Done. ${files.length} ${files.length === 1 ? "file is" : "files are"} ready to download.`,
      )
    } catch (e) {
      const message = e instanceof ApiError ? e.message : "Something went wrong. Try again."
      setError(message)
      analytics.failed(message)
      onMessage("There was a problem.")
      if (uploaded.length) void deleteFiles(uploaded)
    } finally {
      setStage({ kind: "idle" })
    }
  }

  async function download(fileId: string) {
    try {
      const link = await downloadLink(result!.jobId, fileId)
      const a = document.createElement("a")
      a.href = link.url
      a.download = link.fileName
      a.rel = "noopener"
      document.body.append(a)
      a.click()
      a.remove()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The download link couldn't be created.")
    }
  }

  async function deleteNow() {
    if (!result) return
    await deleteFiles([...result.uploaded, ...result.files.map((f) => f.fileId)])
    setResult(null)
    onMessage("Your files were deleted from our servers.")
  }

  return (
    <section className="server-processing" aria-labelledby="server-heading">
      <h2 id="server-heading" className="workspace-subheading">
        <Server size={16} aria-hidden="true" /> Processed on our servers
      </h2>
      <p>
        {serverOnly
          ? `This conversion needs our servers: browsers can't read ${entries.length === 1 ? "this file" : "these files"} accurately (${formatBytes(total)}).`
          : `${entries.length === 1 ? "This file is" : "These files are"} too large to process safely in your browser (${formatBytes(total)}).`}{" "}
        To continue, {entries.length === 1 ? "it" : "they"} will be uploaded over an encrypted
        connection, processed, and deleted automatically within 24 hours. You can delete{" "}
        {entries.length === 1 ? "it" : "them"} sooner after downloading.
      </p>
      {!result && (
        <label className="server-consent">
          <input
            type="checkbox"
            checked={consent}
            disabled={busy}
            onChange={(e) => setConsent(e.target.checked)}
          />
          Upload and process on your servers
        </label>
      )}

      {stage.kind === "uploading" && (
        <Progress
          label={`Uploading ${formatBytes(stage.loaded)} of ${formatBytes(stage.total)}`}
          value={stage.loaded / stage.total}
        />
      )}
      {stage.kind === "working" && <Progress label="Processing on our servers" />}
      {error && <ErrorSummary errors={[error]} onDismiss={() => setError(null)} />}

      {result && (
        <div className="result-list">
          <ul>
            {result.files.map((file) => (
              <li key={file.fileId}>
                <span className="file-queue-copy">
                  <strong>{file.name}</strong>
                  <small>{formatBytes(file.size)} · deleted automatically within 24 hours</small>
                </span>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => void download(file.fileId)}
                  aria-label={`Download ${file.name}`}
                >
                  <Download size={16} aria-hidden="true" /> Download
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="button-secondary" onClick={() => void deleteNow()}>
            <Trash2 size={16} aria-hidden="true" /> Delete from our servers now
          </button>
        </div>
      )}

      {!result && (
        <div className="workspace-actions">
          <button
            type="button"
            className="button-primary"
            onClick={() => void run()}
            disabled={!consent || busy}
          >
            <Play size={16} aria-hidden="true" /> {busy ? "Working…" : actionLabel}
          </button>
        </div>
      )}
    </section>
  )
}
