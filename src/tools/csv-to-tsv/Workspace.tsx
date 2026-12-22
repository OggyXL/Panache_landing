"use client"

import { TextToolWorkspace } from "@/components/workspace/TextToolWorkspace"
import type { ToolDef } from "../types"
import { csvToTsvOptions } from "./schema"

export default function CsvToTsvWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <TextToolWorkspace
      tool={tool}
      actionLabel="Convert to TSV"
      placeholder={'name,city\n"Lovelace, Ada",London'}
      defaults={csvToTsvOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "delimiter",
          label: "Separator in your CSV",
          choices: [
            { value: "auto", label: "Detect automatically" },
            { value: ",", label: "Comma (,)" },
            { value: ";", label: "Semicolon (;)" },
          ],
        },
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
