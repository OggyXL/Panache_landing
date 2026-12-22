"use client"

import { CircleAlert, X } from "lucide-react"

type ErrorSummaryProps = {
  errors: string[]
  onDismiss?: () => void
}

/** Problems with the files or the run. Announced at once (role="alert"). */
export function ErrorSummary({ errors, onDismiss }: ErrorSummaryProps) {
  if (errors.length === 0) return null
  return (
    <div className="error-summary" role="alert">
      <CircleAlert size={18} aria-hidden="true" className="error-summary-icon" />
      <div>
        <p className="error-summary-title">
          {errors.length === 1 ? "There was a problem" : `There were ${errors.length} problems`}
        </p>
        <ul>
          {errors.map((error, i) => (
            <li key={`${i}-${error}`}>{error}</li>
          ))}
        </ul>
      </div>
      {onDismiss && (
        <button
          type="button"
          className="icon-button"
          aria-label="Dismiss problems"
          onClick={onDismiss}
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
