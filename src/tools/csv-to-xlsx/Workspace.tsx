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
import { useWorkerJobs } from "@/components/workspace/useWorkerJobs"
import { describeError } from "../data/result"
import { acceptAttribute } from "../formats"
import { limitsHint } from "../limits"
import type { ToolDef } from "../types"
import type { BinaryResult } from "./process"
import { csvToXlsxOptions } from "./schema"

const CRASHED: BinaryResult = {
  ok: false,
  error: { message: "The tool stopped unexpectedly. Try again." },
}
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

/** CSV file in, Excel workbook out, built in a Web Worker: nothing is uploaded. */
export default function CsvToXlsxWorkspace({ tool }: { tool: ToolDef }) {
  const queue = useFileQueue(tool)
  const analytics = useToolAnalytics(tool.id)
  const defaults = csvToXlsxOptions.parse({})
  const [options, setOptions] = useState<OptionValues>(defaults)
  const [results, setResults] = useState<ResultFile[] | null>(null)
  const [running, setRunning] = useState(false)
  const run = useWorkerJobs<
    { toolId: string; input: string; options: unknown; name: string },
    BinaryResult
  >(
    () => new Worker(new URL("../../workers/data.worker.ts", import.meta.url), { type: "module" }),
    CRASHED,
  )

  async function convert() {
    const entry = queue.entries[0]
    if (!entry) return
    setRunning(true)
    setResults(null)
    queue.setErrors([])
    queue.setMessage("Working…")
    const stem = entry.file.name.replace(/\.[^.]+$/, "") || "converted"
    const result = await run({
      toolId: tool.id,
      input: await entry.file.text(),
      options,
      name: stem,
    })
    setRunning(false)
    if (result.ok) {
      analytics.succeeded(1)
      setResults([
        { name: `${stem}.xlsx`, blob: new Blob([result.bytes as BlobPart], { type: XLSX_TYPE }) },
      ])
      queue.setMessage(`Done. ${result.note}`)
    } else {
      const message = describeError(result.error)
      analytics.failed(message)
      queue.setErrors([message])
      queue.setMessage("There was a problem.")
    }
  }

  return (
    <section className="workspace" aria-label={`${tool.name} workspace`}>
      <Dropzone
        accept={acceptAttribute(tool.inputs)}
        multiple={false}
        disabled={running}
        hint={limitsHint(tool)}
        onFiles={(files) => {
          setResults(null)
          queue.add(files, { replace: true })
        }}
      />
      <ErrorSummary errors={queue.errors} onDismiss={() => queue.setErrors([])} />
      <FileQueue
        items={queue.items}
        onRemove={(id) => {
          setResults(null)
          queue.remove(id)
        }}
        disabled={running}
      />
      <OptionsPanel
        values={options}
        onChange={setOptions}
        disabled={running}
        fields={[
          {
            type: "select",
            name: "delimiter",
            label: "Separator in your CSV",
            choices: [
              { value: "auto", label: "Detect automatically" },
              { value: ",", label: "Comma (,)" },
              { value: ";", label: "Semicolon (;)" },
              { value: "\t", label: "Tab" },
            ],
          },
          {
            type: "checkbox",
            name: "numbers",
            label: "Store plain numbers as numbers",
            hint: "Only simple numbers like 1204 or -3.5. Codes with leading zeros (007), dates and anything else stay exactly as written.",
          },
          {
            type: "checkbox",
            name: "header",
            label: "First row is a header",
            hint: "Makes it bold and keeps it in view while scrolling.",
          },
        ]}
      />
      {running && <Progress label="Building your workbook" />}
      {results && <ResultList files={results} zipName={`${tool.slug}.zip`} />}
      {queue.entries.length > 0 && (
        <div className="workspace-actions">
          {results && (
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                queue.clear()
                setResults(null)
                setOptions(defaults)
                queue.setMessage("Cleared. Add a new file to start again.")
              }}
            >
              <RotateCcw size={16} aria-hidden="true" /> Start over
            </button>
          )}
          <button
            type="button"
            className="button-primary"
            onClick={() => void convert()}
            disabled={running || !queue.ready}
          >
            <Play size={16} aria-hidden="true" /> {running ? "Working…" : "Convert to Excel"}
          </button>
        </div>
      )}
      <LiveRegion message={queue.message} />
    </section>
  )
}
