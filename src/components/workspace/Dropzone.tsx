"use client"

import { useId, useRef, useState, useSyncExternalStore, type DragEvent } from "react"
import { Upload } from "lucide-react"

type DropzoneProps = {
  /** Value for the file input's accept attribute. */
  accept: string
  multiple: boolean
  disabled?: boolean
  /** Formats and limits, shown under the button and read with it by screen readers. */
  hint: string
  onFiles: (files: File[]) => void
}

const subscribeNothing = () => () => {}
const isClient = () => true
const isServer = () => false

/**
 * Drag-and-drop area with a real button for mouse, keyboard and touch. The button opens
 * the system file picker; dropping files anywhere on the area works too.
 */
export function Dropzone({ accept, multiple, disabled = false, hint, onFiles }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const [dragging, setDragging] = useState(false)
  // dragenter/dragleave fire for every child element; count them to know when the drag leaves.
  const depth = useRef(0)
  // True once hydrated, so handlers are attached; tests wait for it before interacting.
  const ready = useSyncExternalStore(subscribeNothing, isClient, isServer)

  function hasFiles(event: DragEvent) {
    return Array.from(event.dataTransfer.types).includes("Files")
  }

  function handleDragEnter(event: DragEvent) {
    if (disabled || !hasFiles(event)) return
    event.preventDefault()
    depth.current++
    setDragging(true)
  }

  function handleDragOver(event: DragEvent) {
    if (disabled || !hasFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
  }

  function handleDragLeave() {
    depth.current = Math.max(0, depth.current - 1)
    if (depth.current === 0) setDragging(false)
  }

  function handleDrop(event: DragEvent) {
    if (disabled) return
    event.preventDefault()
    depth.current = 0
    setDragging(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) onFiles(files)
  }

  return (
    <div
      className="dropzone"
      data-dragging={dragging || undefined}
      data-disabled={disabled || undefined}
      data-testid="dropzone"
      data-ready={ready || undefined}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <span className="dropzone-icon" aria-hidden="true">
        <Upload size={24} strokeWidth={1.8} />
      </span>
      <p className="dropzone-title">
        {dragging ? "Drop to add" : multiple ? "Drop files here, or" : "Drop a file here, or"}
      </p>
      <button
        type="button"
        className="button-primary"
        disabled={disabled}
        aria-describedby={hintId}
        onClick={() => inputRef.current?.click()}
      >
        {multiple ? "Choose files" : "Choose a file"}
      </button>
      <p className="dropzone-hint" id={hintId}>
        {hint}
      </p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        hidden
        data-testid="file-input"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          // Reset so choosing the same file again still fires a change event.
          event.target.value = ""
          if (files.length > 0) onFiles(files)
        }}
      />
    </div>
  )
}
