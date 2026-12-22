"use client"

import { Check, Download, RotateCcw } from "lucide-react"
import { formatBytes } from "@/lib/files/format-bytes"

type ResultCardProps = {
  filename: string
  size: number
  onDownload: () => void
  onStartOver: () => void
  /** Optional extra line, e.g. "42% smaller than the original". */
  note?: string
}

export function ResultCard({ filename, size, onDownload, onStartOver, note }: ResultCardProps) {
  return (
    <section className="result-card" aria-labelledby="result-heading">
      <span className="result-icon" aria-hidden="true">
        <Check size={20} />
      </span>
      <div className="result-copy">
        <h2 id="result-heading" className="workspace-subheading">
          Your file is ready
        </h2>
        <p>
          {filename} · {formatBytes(size)}
        </p>
        {note && <p className="result-note">{note}</p>}
      </div>
      <div className="result-actions">
        <button type="button" className="button-primary" onClick={onDownload}>
          <Download size={16} aria-hidden="true" /> Download
        </button>
        <button type="button" className="button-secondary" onClick={onStartOver}>
          <RotateCcw size={16} aria-hidden="true" /> Start over
        </button>
      </div>
    </section>
  )
}
