"use client"

import { TextToolWorkspace } from "@/components/workspace/TextToolWorkspace"
import type { ToolDef } from "../types"
import { jsonFormatterOptions } from "./schema"

export default function JsonFormatterWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <TextToolWorkspace
      tool={tool}
      actionLabel="Format JSON"
      placeholder={'{"name": "Ada", "tags": ["math", "code"]}'}
      defaults={jsonFormatterOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "style",
          label: "Layout",
          choices: [
            { value: "2", label: "Pretty, 2 spaces" },
            { value: "4", label: "Pretty, 4 spaces" },
            { value: "tab", label: "Pretty, tabs" },
            { value: "minify", label: "Minified (one line)" },
          ],
        },
        { type: "checkbox", name: "sortKeys", label: "Sort keys alphabetically" },
      ]}
    />
  )
}
