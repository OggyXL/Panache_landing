"use client"

/**
 * Polite status announcements for screen readers ("2 files added", "Processing…").
 * Always rendered, so assistive technology is already watching it when text changes.
 */
export function LiveRegion({ message }: { message: string }) {
  return (
    <p className="sr-only" role="status" aria-live="polite" data-testid="workspace-status">
      {message}
    </p>
  )
}
