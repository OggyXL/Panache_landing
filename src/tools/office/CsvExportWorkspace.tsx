"use client"

import { ServerToolWorkspace } from "@/components/workspace/ServerToolWorkspace"
import type { ToolDef } from "../types"
import { spreadsheetToCsvOptions } from "./schema"

/** Spreadsheet to CSV (XLSX and ODS): which sheets, and the separator. */
export function CsvExportWorkspace({ tool }: { tool: ToolDef }) {
  return (
    <ServerToolWorkspace
      tool={tool}
      actionLabel="Convert to CSV"
      defaults={spreadsheetToCsvOptions.parse({})}
      fields={[
        {
          type: "select",
          name: "sheets",
          label: "Sheets",
          choices: [
            { value: "all", label: "Every sheet (one CSV file each)" },
            { value: "first", label: "First sheet only" },
          ],
        },
        {
          type: "select",
          name: "delimiter",
          label: "Separator",
          hint: "Excel in many European languages expects semicolons.",
          choices: [
            { value: "comma", label: "Comma ( , )" },
            { value: "semicolon", label: "Semicolon ( ; )" },
            { value: "tab", label: "Tab" },
          ],
        },
      ]}
    />
  )
}
