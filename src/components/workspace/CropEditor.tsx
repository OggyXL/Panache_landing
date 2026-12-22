"use client"

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import type { Size } from "@/lib/images/dimensions"
import type { OptionValues } from "./OptionsPanel"

type Box = { x: number; y: number; width: number; height: number }
const MIN = 8

function clampBox(box: Box, image: Size): Box {
  const width = Math.round(Math.max(MIN, Math.min(box.width, image.width)))
  const height = Math.round(Math.max(MIN, Math.min(box.height, image.height)))
  return {
    x: Math.round(Math.max(0, Math.min(box.x, image.width - width))),
    y: Math.round(Math.max(0, Math.min(box.y, image.height - height))),
    width,
    height,
  }
}

type CropEditorProps = {
  file: File
  values: OptionValues
  onChange: (values: OptionValues) => void
}

/**
 * Crop box over a preview of the image. Drag the box to move it and the corner handle to
 * resize it; with the keyboard, arrow keys move it and Shift + arrow keys resize it.
 * Coordinates are in pixels of the upright image, the same as the number fields.
 */
export function CropEditor({ file, values, onChange }: CropEditorProps) {
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const [image, setImage] = useState<Size | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    mode: "move" | "resize"
    startX: number
    startY: number
    start: Box
  } | null>(null)

  const box: Box | null = image
    ? Number(values.cropWidth) > 0 && Number(values.cropHeight) > 0
      ? clampBox(
          {
            x: Number(values.cropX),
            y: Number(values.cropY),
            width: Number(values.cropWidth),
            height: Number(values.cropHeight),
          },
          image,
        )
      : { x: 0, y: 0, width: image.width, height: image.height }
    : null

  function update(next: Box) {
    if (!image) return
    const b = clampBox(next, image)
    onChange({ ...values, cropX: b.x, cropY: b.y, cropWidth: b.width, cropHeight: b.height })
  }

  /** Screen pixels → image pixels. */
  function scale() {
    const rect = frame.current?.getBoundingClientRect()
    return image && rect && rect.width > 0 ? image.width / rect.width : 1
  }

  function beginDrag(event: PointerEvent<HTMLElement>, mode: "move" | "resize") {
    if (!box) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { mode, startX: event.clientX, startY: event.clientY, start: box }
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const d = drag.current
    if (!d) return
    const k = scale()
    const dx = (event.clientX - d.startX) * k
    const dy = (event.clientY - d.startY) * k
    update(
      d.mode === "move"
        ? { ...d.start, x: d.start.x + dx, y: d.start.y + dy }
        : { ...d.start, width: d.start.width + dx, height: d.start.height + dy },
    )
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!box || !image) return
    const step = Math.max(1, Math.round(image.width / 100)) * (event.altKey ? 10 : 1)
    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0
    const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0
    if (!dx && !dy) return
    event.preventDefault()
    update(
      event.shiftKey
        ? { ...box, width: box.width + dx, height: box.height + dy }
        : { ...box, x: box.x + dx, y: box.y + dy },
    )
  }

  const pct = (value: number, total: number) => `${(value / total) * 100}%`

  return (
    <div className="crop-editor">
      <div className="crop-frame" ref={frame}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
        <img
          src={url}
          alt="Preview of the image to crop"
          draggable={false}
          onLoad={(e) =>
            setImage({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })
          }
        />
        {box && image && (
          <div
            className="crop-box"
            role="group"
            tabIndex={0}
            aria-label={`Crop area, ${box.width} by ${box.height} pixels at ${box.x}, ${box.y}. Arrow keys move it; Shift and arrow keys resize it.`}
            data-testid="crop-box"
            style={{
              left: pct(box.x, image.width),
              top: pct(box.y, image.height),
              width: pct(box.width, image.width),
              height: pct(box.height, image.height),
            }}
            onPointerDown={(e) => beginDrag(e, "move")}
            onPointerMove={onPointerMove}
            onPointerUp={() => (drag.current = null)}
            onKeyDown={onKeyDown}
          >
            <span
              className="crop-handle"
              aria-hidden="true"
              onPointerDown={(e) => beginDrag(e, "resize")}
              onPointerMove={onPointerMove}
              onPointerUp={() => (drag.current = null)}
            />
          </div>
        )}
      </div>
      {image && (
        <p className="option-hint">
          Image: {image.width} × {image.height} pixels. Crop: {box?.width} × {box?.height}.
        </p>
      )}
    </div>
  )
}
