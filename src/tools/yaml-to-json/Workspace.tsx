"use client"

import { TextToolWorkspace } from "@/components/workspace/TextToolWorkspace"
import type { ToolDef } from "../types"
import { yamlToJsonOptions } from "./schema"

export default function YamlToJsonWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <TextToolWorkspace
      tool={tool}
      actionLabel="Convert to JSON"
      placeholder={"server:\n  port: 8080\n  debug: false"}
      defaults={yamlToJsonOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "style",
          label: "Layout",
          choices: [
            { value: "2", label: "Pretty, 2 spaces" },
            { value: "4", label: "Pretty, 4 spaces" },
            { value: "minify", label: "Minified (one line)" },
          ],
        },
      ]}
    />
  )
}
