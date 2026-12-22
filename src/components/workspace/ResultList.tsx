"use client"

import { Download, FileArchive } from "lucide-react"
import { downloadBlob } from "@/lib/files/download"
import { formatBytes } from "@/lib/files/format-bytes"
import { makeZip } from "@/lib/files/zip"

export type ResultFile = { name: string; blob: Blob; detail?: string }

/** Finished files: download each one, or all of them as a ZIP. */
export function ResultList({ files, zipName }: { files: ResultFile[]; zipName: string }) {
  if (files.length === 0) return null

  async function downloadAll() {
    const entries = await Promise.all(
      files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) })),
    )
    downloadBlob(new Blob([makeZip(entries) as BlobPart], { type: "application/zip" }), zipName)
  }

  return (
    <section className="result-list" aria-labelledby="results-heading">
      <h2 id="results-heading" className="workspace-subheading">
        {files.length === 1 ? "Your file is ready" : `${files.length} files are ready`}
      </h2>
      <ul>
        {files.map((file) => (
          <li key={file.name}>
            <span className="file-queue-copy">
              <strong>{file.name}</strong>
              <small>
                {file.detail ? `${file.detail} · ` : ""}
                {formatBytes(file.blob.size)}
              </small>
            </span>
            <button
              type="button"
              className="button-secondary"
              onClick={() => downloadBlob(file.blob, file.name)}
              aria-label={`Download ${file.name}`}
            >
              <Download size={16} aria-hidden="true" /> Download
            </button>
          </li>
        ))}
      </ul>
      {files.length > 1 && (
        <button type="button" className="button-secondary" onClick={() => void downloadAll()}>
          <FileArchive size={16} aria-hidden="true" /> Download all (ZIP)
        </button>
      )}
    </section>
  )
}
