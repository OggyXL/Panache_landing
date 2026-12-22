import type { ReactNode } from "react"
import { Breadcrumbs } from "./Breadcrumbs"

type ProsePageProps = {
  title: string
  path: string
  intro: string
  /** Shown under the title, e.g. "Last updated 22 December 2026". */
  updated?: string
  children: ReactNode
}

/** Layout for text pages: privacy, terms, help, about. */
export function ProsePage({ title, path, intro, updated, children }: ProsePageProps) {
  return (
    <main id="main-content" className="page">
      <Breadcrumbs crumbs={[{ name: title, path }]} />
      <header className="page-hero">
        <h1>{title}</h1>
        <p>{intro}</p>
        {updated && <p className="page-updated">{updated}</p>}
      </header>
      <div className="prose">{children}</div>
    </main>
  )
}
