"use client"

import { TextToolWorkspace } from "@/components/workspace/TextToolWorkspace"
import type { ToolDef } from "../types"
import { jsonToYamlOptions } from "./schema"

export default function JsonToYamlWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <TextToolWorkspace
      tool={tool}
      actionLabel="Convert to YAML"
      placeholder={'{"server": {"port": 8080, "debug": false}}'}
      defaults={jsonToYamlOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "indent",
          label: "Indent",
          choices: [
            { value: "2", label: "2 spaces" },
            { value: "4", label: "4 spaces" },
          ],
        },
        { type: "checkbox", name: "sortKeys", label: "Sort keys alphabetically" },
      ]}
    />
  )
}
