import type { ReactNode } from "react"
import { Breadcrumbs } from "@/components/layout/Breadcrumbs"

/** Layout for sign-in and account pages: title, short intro, then the (client) content. */
export function AccountPageLayout({
  title,
  path,
  intro,
  children,
}: {
  title: string
  path: string
  intro: string
  children: ReactNode
}) {
  return (
    <main id="main-content" className="page">
      <Breadcrumbs crumbs={[{ name: title, path }]} />
      <header className="page-hero">
        <h1>{title}</h1>
        <p>{intro}</p>
      </header>
      {children}
    </main>
  )
}
