import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Breadcrumbs } from "@/components/layout/Breadcrumbs"
import { JsonLd } from "@/components/seo/JsonLd"
import { ToolGrid } from "@/components/tools/ToolCard"
import { collectionPageJsonLd } from "@/lib/seo/json-ld"
import { buildMetadata } from "@/lib/seo/metadata"
import { CATEGORY_ICONS } from "@/tools/category-icons"
import { categoryPath } from "@/tools/categories"
import { CATEGORIES, liveTools, toolPath, toolsInCategory } from "@/tools/registry"

const TITLE = "All file tools: PDF, image and data"
const DESCRIPTION =
  "Every Filemora tool in one place: PDF, image, data, document, spreadsheet and archive tools, with what each one accepts."

export const metadata: Metadata = buildMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/tools",
})

export default function ToolsPage() {
  return (
    <main id="main-content" className="page">
      <Breadcrumbs crumbs={[{ name: "All tools", path: "/tools" }]} />
      <JsonLd
        data={collectionPageJsonLd({
          name: "All file tools",
          description: DESCRIPTION,
          path: "/tools",
          items: liveTools().map((t) => ({ name: t.name, path: toolPath(t) })),
        })}
      />
      <header className="page-hero">
        <h1>All file tools</h1>
        <p>
          Pick the kind of file you’re working with. Tools marked “Coming soon” are being built and
          will appear here as they’re ready.
        </p>
      </header>

      {CATEGORIES.map((category) => {
        const Icon = CATEGORY_ICONS[category.id]
        return (
          <section
            key={category.id}
            className="page-section"
            aria-labelledby={`${category.id}-heading`}
          >
            <div className="page-section-heading">
              <span className={`category-icon ${category.tint}`} aria-hidden="true">
                <Icon size={20} strokeWidth={1.8} />
              </span>
              <h2 id={`${category.id}-heading`}>{category.name}</h2>
              <Link href={categoryPath(category)} className="text-link">
                View {category.name.toLowerCase()} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <ToolGrid tools={toolsInCategory(category.id)} />
          </section>
        )
      })}
    </main>
  )
}
