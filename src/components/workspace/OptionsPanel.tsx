"use client"

import { useId } from "react"

type BaseField = {
  name: string
  label: string
  hint?: string
  /** Show the field only when this returns true for the current values. */
  visible?: (values: OptionValues) => boolean
}

export type OptionField =
  | (BaseField & { type: "select"; choices: { value: string; label: string }[] })
  | (BaseField & { type: "checkbox" })
  | (BaseField & { type: "number"; min: number; max: number; step?: number; unit?: string })
  | (BaseField & {
      type: "range"
      min: number
      max: number
      step: number
      /** How to show the value, e.g. 0.8 → "80%". */
      format?: (value: number) => string
    })
  | (BaseField & { type: "color" })
  | (BaseField & { type: "text"; placeholder?: string; maxLength?: number })

export type OptionValues = Record<string, string | number | boolean>

type OptionsPanelProps = {
  fields: OptionField[]
  values: OptionValues
  onChange: (values: OptionValues) => void
  disabled?: boolean
}

/** Tool options as plain, labelled form controls. */
export function OptionsPanel({ fields, values, onChange, disabled = false }: OptionsPanelProps) {
  const baseId = useId()
  const shown = fields.filter((field) => !field.visible || field.visible(values))
  if (shown.length === 0) return null
  const set = (name: string, value: string | number | boolean) =>
    onChange({ ...values, [name]: value })

  return (
    <fieldset className="options-panel" disabled={disabled}>
      <legend className="workspace-subheading">Options</legend>
      {shown.map((field) => {
        const id = `${baseId}-${field.name}`
        const hintId = field.hint ? `${id}-hint` : undefined
        const value = values[field.name]
        let control
        switch (field.type) {
          case "select":
            control = (
              <>
                <label htmlFor={id}>{field.label}</label>
                <select
                  id={id}
                  value={String(value)}
                  aria-describedby={hintId}
                  onChange={(e) => set(field.name, e.target.value)}
                >
                  {field.choices.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              </>
            )
            break
          case "checkbox":
            control = (
              <label htmlFor={id}>
                <input
                  id={id}
                  type="checkbox"
                  checked={Boolean(value)}
                  aria-describedby={hintId}
                  onChange={(e) => set(field.name, e.target.checked)}
                />
                {field.label}
              </label>
            )
            break
          case "number":
            control = (
              <>
                <label htmlFor={id}>
                  {field.label}
                  {field.unit ? ` (${field.unit})` : ""}
                </label>
                <input
                  id={id}
                  type="number"
                  inputMode="numeric"
                  min={field.min}
                  max={field.max}
                  step={field.step ?? 1}
                  value={value === 0 ? "" : String(value)}
                  placeholder="Auto"
                  aria-describedby={hintId}
                  onChange={(e) =>
                    set(field.name, e.target.value === "" ? 0 : Number(e.target.value))
                  }
                />
              </>
            )
            break
          case "range":
            control = (
              <>
                <label htmlFor={id}>
                  {field.label}:{" "}
                  <output htmlFor={id}>
                    {field.format ? field.format(Number(value)) : String(value)}
                  </output>
                </label>
                <input
                  id={id}
                  type="range"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  value={Number(value)}
                  aria-describedby={hintId}
                  aria-valuetext={field.format ? field.format(Number(value)) : undefined}
                  onChange={(e) => set(field.name, Number(e.target.value))}
                />
              </>
            )
            break
          case "text":
            control = (
              <>
                <label htmlFor={id}>{field.label}</label>
                <input
                  id={id}
                  type="text"
                  value={String(value ?? "")}
                  placeholder={field.placeholder}
                  maxLength={field.maxLength ?? 200}
                  aria-describedby={hintId}
                  onChange={(e) => set(field.name, e.target.value)}
                />
              </>
            )
            break
          case "color":
            control = (
              <>
                <label htmlFor={id}>{field.label}</label>
                <input
                  id={id}
                  type="color"
                  value={String(value)}
                  aria-describedby={hintId}
                  onChange={(e) => set(field.name, e.target.value)}
                />
              </>
            )
            break
        }
        return (
          <div className={`option option-${field.type}`} key={field.name}>
            {control}
            {field.hint && (
              <p className="option-hint" id={hintId}>
                {field.hint}
              </p>
            )}
          </div>
        )
      })}
    </fieldset>
  )
}
