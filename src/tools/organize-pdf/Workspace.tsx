"use client"

import { useCallback, useState } from "react"
import { ErrorSummary } from "@/components/workspace/ErrorSummary"
import { PageOrganizer, type OrganizedPage } from "@/components/workspace/PageOrganizer"
import { PdfToolWorkspace } from "@/components/workspace/PdfToolWorkspace"
import type { ToolDef } from "../types"

export default function OrganizePdfWorkspace({ tool }: { tool: ToolDef }) {
  const [pages, setPages] = useState<OrganizedPage[]>([])
  const [error, setError] = useState<string | null>(null)
  const onError = useCallback((message: string) => setError(message), [])

  return (
    <PdfToolWorkspace
      tool={tool}
      actionLabel="Save PDF"
      defaults={{}}
      fields={[]}
      extraOptions={{ pages }}
      editor={(entry) => (
        <>
          {error && <ErrorSummary errors={[error]} onDismiss={() => setError(null)} />}
          <PageOrganizer key={entry.id} file={entry.file} onChange={setPages} onError={onError} />
        </>
      )}
    />
  )
}
