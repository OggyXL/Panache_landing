"use client"

import { useToolAnalytics } from "./useToolAnalytics"
import { useId, useState } from "react"
import { Check, Copy, Download, Play } from "lucide-react"
import { downloadBlob } from "@/lib/files/download"
import { detectFileFormat } from "@/lib/files/detect"
import { replaceExtension } from "@/lib/files/filename"
import { formatBytes } from "@/lib/files/format-bytes"
import { checkSelection, formatError } from "@/lib/files/validate"
import { describeError } from "@/tools/data/result"
import { byteLength, decodeText } from "@/tools/data/text"
import { FORMATS, acceptAttribute } from "@/tools/formats"
import { limitsHint } from "@/tools/limits"
import type { ToolDef } from "@/tools/types"
import { Dropzone } from "./Dropzone"
import { ErrorSummary } from "./ErrorSummary"
import { LiveRegion } from "./LiveRegion"
import { OptionsPanel, type OptionField, type OptionValues } from "./OptionsPanel"
import { useDataWorker } from "./useDataWorker"

type TextToolWorkspaceProps = {
  tool: ToolDef
  fields: OptionField[]
  defaults: OptionValues
  /** Example input shown as the textarea placeholder. */
  placeholder: string
  /** Label of the run button, e.g. "Format JSON". */
  actionLabel: string
}

/**
 * Workspace for tools that turn text into text (JSON, YAML, CSV, TSV). Paste text or open a
 * file, set options, run in a Web Worker, then copy or download the result.
 */
export function TextToolWorkspace({
  tool,
  fields,
  defaults,
  placeholder,
  actionLabel,
}: TextToolWorkspaceProps) {
  const runTool = useDataWorker()
  const analytics = useToolAnalytics(tool.id)
  const inputId = useId()
  const outputId = useId()
  const [input, setInput] = useState("")
  const [fileName, setFileName] = useState<string | null>(null)
  const [options, setOptions] = useState<OptionValues>(defaults)
  const [output, setOutput] = useState<string | null>(null)
  const [note, setNote] = useState("")
  const [errors, setErrors] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const [copied, setCopied] = useState(false)
  const [message, setMessage] = useState("")

  const inputFormat = FORMATS[tool.inputs[0]]
  const outputFormat = FORMATS[tool.outputs[0]]

  function changeInput(text: string) {
    setInput(text)
    setOutput(null)
    setCopied(false)
  }

  async function openFile(files: File[]) {
    const { accepted, errors: selectionErrors } = checkSelection(files, 0, tool.limits)
    const file = accepted[0]
    if (!file) {
      setErrors(selectionErrors)
      setMessage("The file was not opened.")
      return
    }
    const bytes = new Uint8Array(await file.arrayBuffer())
    const typeError = formatError(file.name, await detectFileFormat(file), tool.inputs)
    if (typeError) {
      setErrors([typeError])
      setMessage("The file was not opened.")
      return
    }
    const { text, encoding } = decodeText(bytes)
    setErrors([])
    setFileName(file.name)
    changeInput(text)
    setNote(
      encoding === "windows-1252"
        ? `${file.name} isn't UTF-8, so it was read as Windows-1252 (Western European). Check accented letters in the result.`
        : "",
    )
    setMessage(`${file.name} opened.`)
  }

  async function run() {
    if (input.trim() === "") {
      setErrors(["Paste some text or open a file first."])
      return
    }
    const size = byteLength(input)
    if (size > tool.limits.maxBytes) {
      setErrors([
        `The input is ${formatBytes(size)}. This tool accepts up to ${formatBytes(tool.limits.maxBytes)}.`,
      ])
      return
    }
    setRunning(true)
    setErrors([])
    setMessage("Working…")
    const result = await runTool(tool.id, input, options)
    setRunning(false)
    if (result.ok) {
      analytics.succeeded(1)
      setOutput(result.output)
      setNote(result.note ?? "")
      setCopied(false)
      setMessage(`Done. ${result.note ?? ""}`.trim())
    } else {
      setOutput(null)
      analytics.failed(result.error.message)
      setErrors([describeError(result.error)])
      setMessage("There was a problem with the input.")
    }
  }

  async function copy() {
    if (output === null) return
    await navigator.clipboard.writeText(output)
    setCopied(true)
    setMessage("Copied to the clipboard.")
  }

  function download() {
    if (output === null) return
    const name = replaceExtension(
      fileName ?? `converted${inputFormat.extensions[0]}`,
      outputFormat.extensions[0],
    )
    downloadBlob(new Blob([output], { type: `${outputFormat.mimeTypes[0]};charset=utf-8` }), name)
    setMessage(`Downloading ${name}.`)
  }

  return (
    <section className="workspace" aria-label={`${tool.name} workspace`}>
      <Dropzone
        accept={acceptAttribute(tool.inputs)}
        multiple={false}
        hint={`${limitsHint(tool)} · or paste text below`}
        onFiles={(files) => void openFile(files)}
      />

      <div className="text-panes">
        <div className="text-pane">
          <label htmlFor={inputId} className="workspace-subheading">
            {inputFormat.label} input{fileName ? ` · ${fileName}` : ""}
          </label>
          <textarea
            id={inputId}
            value={input}
            placeholder={placeholder}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => {
              setFileName(null)
              changeInput(e.target.value)
            }}
          />
        </div>
        <div className="text-pane">
          <label htmlFor={outputId} className="workspace-subheading">
            {outputFormat.label} output
          </label>
          <textarea
            id={outputId}
            value={output ?? ""}
            readOnly
            spellCheck={false}
            placeholder="The result appears here."
            data-testid="text-output"
          />
        </div>
      </div>

      <OptionsPanel fields={fields} values={options} onChange={setOptions} disabled={running} />
      <ErrorSummary errors={errors} onDismiss={() => setErrors([])} />
      {note && output !== null && <p className="result-note">{note}</p>}

      <div className="workspace-actions">
        {output !== null && (
          <>
            <button type="button" className="button-secondary" onClick={() => void copy()}>
              {copied ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy"}
            </button>
            <button type="button" className="button-secondary" onClick={download}>
              <Download size={16} aria-hidden="true" /> Download {outputFormat.label}
            </button>
          </>
        )}
        <button
          type="button"
          className="button-primary"
          onClick={() => void run()}
          disabled={running}
        >
          <Play size={16} aria-hidden="true" /> {running ? "Working…" : actionLabel}
        </button>
      </div>
      <LiveRegion message={message} />
    </section>
  )
}
