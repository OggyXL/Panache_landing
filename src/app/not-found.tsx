import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"

// Next.js injects its own noindex tag on 404s; this replaces the layout's "index, follow"
// so the page never sends two conflicting robots tags.
export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
}

export default function NotFound() {
  return (
    <main id="main-content" className="page">
      <header className="page-hero page-hero-center">
        <h1>Page not found</h1>
        <p>The page you’re looking for doesn’t exist or has moved.</p>
        <p>
          <Link href="/tools" className="button-primary">
            Browse all tools <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </p>
      </header>
    </main>
  )
}
