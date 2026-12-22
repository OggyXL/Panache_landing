"use client"

import { ArrowDown, ArrowUp, FileText, GripVertical, X } from "lucide-react"
import { useState } from "react"
import { formatBytes } from "@/lib/files/format-bytes"

export type QueueItem = {
  id: string
  name: string
  size: number
  /** Human label of the detected format, or null while it is being checked. */
  typeLabel: string | null
}

type FileQueueProps = {
  items: QueueItem[]
  onRemove: (id: string) => void
  /** When set, files can be reordered with buttons and by dragging (order matters). */
  onMove?: (id: string, to: number | { before: string }) => void
  disabled?: boolean
}

export function FileQueue({ items, onRemove, onMove, disabled = false }: FileQueueProps) {
  const [dragged, setDragged] = useState<string | null>(null)
  if (items.length === 0) return null
  return (
    <section aria-labelledby="queue-heading" className="file-queue">
      <h2 id="queue-heading" className="workspace-subheading">
        {items.length === 1 ? "1 file" : `${items.length} files`}
      </h2>
      <ul>
        {items.map((item, index) => (
          <li
            key={item.id}
            draggable={Boolean(onMove) && !disabled}
            data-dragging={dragged === item.id || undefined}
            onDragStart={(e) => {
              setDragged(item.id)
              e.dataTransfer.effectAllowed = "move"
            }}
            onDragOver={(e) => {
              if (dragged && dragged !== item.id) e.preventDefault()
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (dragged && onMove) onMove(dragged, { before: item.id })
              setDragged(null)
            }}
            onDragEnd={() => setDragged(null)}
          >
            <span className="file-queue-icon" aria-hidden="true">
              {onMove ? <GripVertical size={18} /> : <FileText size={18} />}
            </span>
            <span className="file-queue-copy">
              <strong>{item.name}</strong>
              <small>
                {formatBytes(item.size)} · {item.typeLabel ?? "Checking…"}
              </small>
            </span>
            {onMove && (
              <>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Move ${item.name} up`}
                  disabled={disabled || index === 0}
                  onClick={() => onMove(item.id, -1)}
                >
                  <ArrowUp size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Move ${item.name} down`}
                  disabled={disabled || index === items.length - 1}
                  onClick={() => onMove(item.id, 1)}
                >
                  <ArrowDown size={16} aria-hidden="true" />
                </button>
              </>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label={`Remove ${item.name}`}
              disabled={disabled}
              onClick={() => onRemove(item.id)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
