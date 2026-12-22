"use client"

import { useState } from "react"
import { Play, RotateCcw } from "lucide-react"
import { Dropzone } from "@/components/workspace/Dropzone"
import { ErrorSummary } from "@/components/workspace/ErrorSummary"
import { FileQueue } from "@/components/workspace/FileQueue"
import { LiveRegion } from "@/components/workspace/LiveRegion"
import { OptionsPanel, type OptionValues } from "@/components/workspace/OptionsPanel"
import { Progress } from "@/components/workspace/Progress"
import { ResultList, type ResultFile } from "@/components/workspace/ResultList"
import { useFileQueue } from "@/components/workspace/useFileQueue"
import { useToolAnalytics } from "@/components/workspace/useToolAnalytics"
import { openPdfForRendering } from "@/lib/pdfjs"
import { acceptAttribute } from "../formats"
import { limitsHint } from "../limits"
import { parsePageRanges, rangeIndexes } from "../pdf/ranges"
import { stemOf } from "../pdf/result"
import type { ToolDef } from "../types"
import { MAX_PAGE_PIXELS, pdfToImagesOptions, type PdfToImagesOptions } from "./schema"

/** Renders pages with PDF.js (which parses in its own worker), one page at a time. */
export default function PdfToImagesWorkspace({ tool }: { tool: ToolDef }) {
  const queue = useFileQueue(tool)
  const analytics = useToolAnalytics(tool.id)
  const [options, setOptions] = useState<OptionValues>(pdfToImagesOptions.parse({}))
  const [results, setResults] = useState<ResultFile[] | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const entry = queue.entries.find((e) => e.checked)

  async function run() {
    if (!entry) return
    const opts = pdfToImagesOptions.parse(options) as PdfToImagesOptions
    setResults(null)
    queue.setErrors([])
    const opened = await openPdfForRendering(
      new Uint8Array(await entry.file.arrayBuffer()),
      entry.file.name,
    )
    if (!opened.ok) {
      analytics.failed(opened.error)
      return queue.setErrors([opened.error])
    }
    const pdf = opened.pdf
    if (pdf.numPages > (tool.limits.maxPages ?? 500)) {
      void pdf.loadingTask.destroy()
      return queue.setErrors([
        `This PDF has ${pdf.numPages} pages. This tool handles up to ${tool.limits.maxPages}.`,
      ])
    }

    let indexes = Array.from({ length: pdf.numPages }, (_, i) => i)
    if (opts.which === "pages") {
      const parsed = parsePageRanges(opts.pages, pdf.numPages)
      if (!parsed.ok) {
        void pdf.loadingTask.destroy()
        return queue.setErrors([parsed.error])
      }
      indexes = [...new Set(rangeIndexes(parsed.ranges))]
    }

    const scale = Number(opts.dpi) / 72
    const type = opts.format === "png" ? "image/png" : "image/jpeg"
    const ext = opts.format === "png" ? "png" : "jpg"
    const stem = stemOf(entry.file.name)
    const done: ResultFile[] = []
    setProgress({ done: 0, total: indexes.length })
    queue.setMessage(`Rendering ${indexes.length} ${indexes.length === 1 ? "page" : "pages"}…`)

    for (const [i, index] of indexes.entries()) {
      const page = await pdf.getPage(index + 1)
      const viewport = page.getViewport({ scale })
      const width = Math.ceil(viewport.width)
      const height = Math.ceil(viewport.height)
      if (width * height > MAX_PAGE_PIXELS) {
        queue.setErrors([
          `Page ${index + 1} is too large at ${opts.dpi} dpi. Choose a lower resolution.`,
        ])
        break
      }
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      await page.render({ canvas, viewport }).promise
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.92))
      canvas.width = 0 // release memory
      page.cleanup()
      if (blob) {
        done.push({
          name: `${stem}-page-${index + 1}.${ext}`,
          blob,
          detail: `${width} × ${height}`,
        })
      }
      setProgress({ done: i + 1, total: indexes.length })
    }
    void pdf.loadingTask.destroy()
    setProgress(null)
    setResults(done)
    if (done.length > 0) analytics.succeeded(done.length)
    queue.setMessage(
      `${done.length} ${done.length === 1 ? "image is" : "images are"} ready to download.`,
    )
  }

  return (
    <section className="workspace" aria-label={`${tool.name} workspace`}>
      <Dropzone
        accept={acceptAttribute(tool.inputs)}
        multiple={false}
        disabled={progress !== null}
        hint={limitsHint(tool)}
        onFiles={(files) => {
          setResults(null)
          queue.add(files, { replace: true })
        }}
      />
      <ErrorSummary errors={queue.errors} onDismiss={() => queue.setErrors([])} />
      <FileQueue items={queue.items} onRemove={queue.remove} disabled={progress !== null} />
      <OptionsPanel
        values={options}
        onChange={setOptions}
        disabled={progress !== null}
        fields={[
          {
            type: "select",
            name: "format",
            label: "Image format",
            choices: [
              { value: "png", label: "PNG (sharp text)" },
              { value: "jpeg", label: "JPEG (smaller, for photos)" },
            ],
          },
          {
            type: "select",
            name: "dpi",
            label: "Resolution",
            choices: [
              { value: "72", label: "72 dpi (screen)" },
              { value: "150", label: "150 dpi (good default)" },
              { value: "300", label: "300 dpi (print)" },
            ],
          },
          {
            type: "select",
            name: "which",
            label: "Pages",
            choices: [
              { value: "all", label: "All pages" },
              { value: "pages", label: "Choose pages" },
            ],
          },
          {
            type: "text",
            name: "pages",
            label: "Page numbers",
            placeholder: "1-3, 5",
            visible: (v) => v.which === "pages",
          },
        ]}
      />
      {progress && (
        <Progress
          label={`Rendering page ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`}
          value={progress.done / progress.total}
        />
      )}
      {results && (
        <ResultList files={results} zipName={`${stemOf(entry?.file.name ?? "pages")}-images.zip`} />
      )}
      {queue.entries.length > 0 && (
        <div className="workspace-actions">
          {results && (
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                queue.clear()
                setResults(null)
              }}
            >
              <RotateCcw size={16} aria-hidden="true" /> Start over
            </button>
          )}
          <button
            type="button"
            className="button-primary"
            onClick={() => void run()}
            disabled={progress !== null || !queue.ready}
          >
            <Play size={16} aria-hidden="true" /> {progress ? "Working…" : "Convert to images"}
          </button>
        </div>
      )}
      <LiveRegion message={queue.message} />
    </section>
  )
}
