import type { OptionField } from "@/components/workspace/OptionsPanel"

const percent = (v: number) => `${Math.round(v * 100)}%`

export const outputFormatField: OptionField = {
  type: "select",
  name: "format",
  label: "Save as",
  choices: [
    { value: "same", label: "Same as the original" },
    { value: "jpeg", label: "JPEG" },
    { value: "png", label: "PNG" },
    { value: "webp", label: "WebP" },
  ],
}

export const qualityField: OptionField = {
  type: "range",
  name: "quality",
  label: "Quality",
  min: 0.1,
  max: 1,
  step: 0.05,
  format: percent,
  hint: "Lower quality makes smaller files. Applies to JPEG and WebP; PNG is always lossless.",
  visible: (v) => v.format !== "png",
}

export const backgroundField: OptionField = {
  type: "color",
  name: "background",
  label: "Background for transparent areas",
  hint: "JPEG can't store transparency, so transparent areas are filled with this colour.",
  visible: (v) => v.format === "jpeg",
}
