"use client"

type ProgressProps = {
  label: string
  /** 0 to 1. Leave out while the length of the work is unknown. */
  value?: number
}

export function Progress({ label, value }: ProgressProps) {
  const percent =
    value === undefined ? undefined : Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div className="progress">
      <div className="progress-label">
        <span>{label}</span>
        {percent !== undefined && <span>{percent}%</span>}
      </div>
      <progress max={100} value={percent} aria-label={label} />
    </div>
  )
}
