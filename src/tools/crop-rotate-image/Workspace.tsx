"use client"

import { CropEditor } from "@/components/workspace/CropEditor"
import { ImageToolWorkspace } from "@/components/workspace/ImageToolWorkspace"
import { backgroundField, outputFormatField, qualityField } from "../image/fields"
import type { ToolDef } from "../types"
import { cropRotateImageOptions } from "./schema"

const cropField = (name: string, label: string) =>
  ({ type: "number", name, label, unit: "px", min: 0, max: 100000 }) as const

export default function CropRotateImageWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <ImageToolWorkspace
      tool={tool}
      actionLabel="Save image"
      defaults={cropRotateImageOptions.parse({})}
      editor={(entry, values, onChange) => (
        <CropEditor key={entry.id} file={entry.file} values={values} onChange={onChange} />
      )}
      fields={[
        cropField("cropX", "Crop from left"),
        cropField("cropY", "Crop from top"),
        cropField("cropWidth", "Crop width"),
        cropField("cropHeight", "Crop height"),
        {
          type: "select",
          name: "rotate",
          label: "Rotate",
          choices: [
            { value: "0", label: "No rotation" },
            { value: "90", label: "90° clockwise" },
            { value: "180", label: "180°" },
            { value: "270", label: "90° anticlockwise" },
          ],
        },
        { type: "checkbox", name: "flipH", label: "Flip horizontally" },
        { type: "checkbox", name: "flipV", label: "Flip vertically" },
        outputFormatField,
        qualityField,
        backgroundField,
      ]}
    />
  )
}
