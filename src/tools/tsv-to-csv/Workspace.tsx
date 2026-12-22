"use client"

import { TextToolWorkspace } from "@/components/workspace/TextToolWorkspace"
import type { ToolDef } from "../types"
import { tsvToCsvOptions } from "./schema"

export default function TsvToCsvWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <TextToolWorkspace
      tool={tool}
      actionLabel="Convert to CSV"
      placeholder={"name\tcity\nAda Lovelace\tLondon"}
      defaults={tsvToCsvOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "delimiter",
          label: "Separator",
          choices: [
            { value: ",", label: "Comma (,)" },
            { value: ";", label: "Semicolon (;), common in Europe" },
          ],
        },
        { type: "checkbox", name: "quoteAll", label: "Put quotes around every field" },
        {
          type: "checkbox",
          name: "escapeFormulae",
          label: "Protect against spreadsheet formulas",
          hint: "Adds ' before cells that start with = + - or @, so spreadsheet apps show them as text instead of running them.",
        },
      ]}
    />
  )
}
