"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, RotateCw, Trash2, Undo2 } from "lucide-react"
import { openPdfForRendering } from "@/lib/pdfjs"

type Card = { index: number; rotate: 0 | 90 | 180 | 270; removed: boolean; thumb: string | null }
export type OrganizedPage = { index: number; rotate: 0 | 90 | 180 | 270 }

const THUMB_WIDTH = 140

type PageOrganizerProps = {
  file: File
  onChange: (pages: OrganizedPage[]) => void
  onError: (message: string) => void
}

/**
 * Thumbnail grid for reordering, turning and removing pages. Every action has a button, so
 * it works with a keyboard and screen reader; pages can also be dragged with a mouse.
 */
export function PageOrganizer({ file, onChange, onError }: PageOrganizerProps) {
  const [cards, setCards] = useState<Card[] | null>(null)
  const [dragged, setDragged] = useState<number | null>(null)
  const [status, setStatus] = useState("")
  const urls = useRef<string[]>([])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const opened = await openPdfForRendering(new Uint8Array(await file.arrayBuffer()), file.name)
      if (cancelled) return
      if (!opened.ok) return onError(opened.error)
      const pdf = opened.pdf
      const initial: Card[] = Array.from({ length: pdf.numPages }, (_, index) => ({
        index,
        rotate: 0,
        removed: false,
        thumb: null,
      }))
      setCards(initial)
      onChange(initial.map(({ index, rotate }) => ({ index, rotate })))
      // Draw thumbnails one by one so the page stays responsive.
      for (let n = 1; n <= pdf.numPages && !cancelled; n++) {
        const page = await pdf.getPage(n)
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: THUMB_WIDTH / base.width })
        const canvas = document.createElement("canvas")
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        await page.render({ canvas, viewport }).promise
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8))
        if (!blob || cancelled) continue
        const url = URL.createObjectURL(blob)
        urls.current.push(url)
        setCards(
          (current) => current?.map((c) => (c.index === n - 1 ? { ...c, thumb: url } : c)) ?? null,
        )
      }
      void pdf.loadingTask.destroy()
    })()
    const created = urls.current
    return () => {
      cancelled = true
      created.forEach((url) => URL.revokeObjectURL(url))
    }
    // onChange and onError are stable callbacks from the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file])

  function update(next: Card[], message: string) {
    setCards(next)
    setStatus(message)
    onChange(next.filter((c) => !c.removed).map(({ index, rotate }) => ({ index, rotate })))
  }

  function move(from: number, to: number) {
    if (!cards || to < 0 || to >= cards.length) return
    const next = [...cards]
    const [card] = next.splice(from, 1)
    next.splice(to, 0, card)
    update(next, `Page ${card.index + 1} moved to position ${to + 1}.`)
  }

  if (!cards) return <p className="option-hint">Reading pages…</p>
  const kept = cards.filter((c) => !c.removed).length

  return (
    <section className="page-organizer" aria-labelledby="organizer-heading">
      <h2 id="organizer-heading" className="workspace-subheading">
        Pages: {kept} of {cards.length} kept
      </h2>
      <ol className="page-grid">
        {cards.map((card, position) => {
          const label = `Page ${card.index + 1}`
          return (
            <li
              key={card.index}
              className="page-card"
              data-removed={card.removed || undefined}
              data-testid="page-card"
              draggable
              onDragStart={() => setDragged(position)}
              onDragOver={(e) => {
                if (dragged !== null && dragged !== position) e.preventDefault()
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (dragged !== null) move(dragged, position)
                setDragged(null)
              }}
              onDragEnd={() => setDragged(null)}
            >
              <div className="page-thumb">
                {card.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local blob thumbnail
                  <img src={card.thumb} alt="" style={{ transform: `rotate(${card.rotate}deg)` }} />
                ) : (
                  <span className="page-thumb-placeholder" aria-hidden="true" />
                )}
              </div>
              <p className="page-label">
                {label}
                {card.rotate ? ` · turned ${card.rotate}°` : ""}
                {card.removed ? " · removed" : ""}
              </p>
              <div className="page-actions">
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Move ${label} earlier`}
                  disabled={position === 0}
                  onClick={() => move(position, position - 1)}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Move ${label} later`}
                  disabled={position === cards.length - 1}
                  onClick={() => move(position, position + 1)}
                >
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Rotate ${label} clockwise`}
                  onClick={() =>
                    update(
                      cards.map((c, i) =>
                        i === position
                          ? { ...c, rotate: ((c.rotate + 90) % 360) as Card["rotate"] }
                          : c,
                      ),
                      `${label} turned to ${(card.rotate + 90) % 360} degrees.`,
                    )
                  }
                >
                  <RotateCw size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={card.removed ? `Restore ${label}` : `Remove ${label}`}
                  onClick={() =>
                    update(
                      cards.map((c, i) => (i === position ? { ...c, removed: !c.removed } : c)),
                      card.removed ? `${label} restored.` : `${label} removed.`,
                    )
                  }
                >
                  {card.removed ? (
                    <Undo2 size={15} aria-hidden="true" />
                  ) : (
                    <Trash2 size={15} aria-hidden="true" />
                  )}
                </button>
              </div>
            </li>
          )
        })}
      </ol>
      <p className="sr-only" role="status" aria-live="polite">
        {status}
      </p>
    </section>
  )
}
