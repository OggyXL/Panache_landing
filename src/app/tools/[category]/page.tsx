import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Breadcrumbs } from "@/components/layout/Breadcrumbs"
import { JsonLd } from "@/components/seo/JsonLd"
import { ToolGrid } from "@/components/tools/ToolCard"
import { collectionPageJsonLd } from "@/lib/seo/json-ld"
import { buildMetadata } from "@/lib/seo/metadata"
import { categoryPath, getCategory } from "@/tools/categories"
import { CATEGORIES, isCategoryLive, isLive, toolPath, toolsInCategory } from "@/tools/registry"

export function generateStaticParams() {
  return CATEGORIES.map((category) => ({ category: category.slug }))
}

export async function generateMetadata({
  params,
}: PageProps<"/tools/[category]">): Promise<Metadata> {
  const category = getCategory((await params).category)
  if (!category) return {}
  return buildMetadata({
    title: category.title,
    description: category.description,
    path: categoryPath(category),
    // A category with nothing live yet is a list of promises: keep it out of search results.
    index: isCategoryLive(category),
  })
}

export default async function CategoryPage({ params }: PageProps<"/tools/[category]">) {
  const category = getCategory((await params).category)
  if (!category) notFound()

  const tools = toolsInCategory(category.id)
  return (
    <main id="main-content" className="page">
      <Breadcrumbs
        crumbs={[
          { name: "All tools", path: "/tools" },
          { name: category.name, path: categoryPath(category) },
        ]}
      />
      {isCategoryLive(category) && (
        <JsonLd
          data={collectionPageJsonLd({
            name: category.name,
            description: category.description,
            path: categoryPath(category),
            items: tools.filter(isLive).map((t) => ({ name: t.name, path: toolPath(t) })),
          })}
        />
      )}
      <header className="page-hero">
        <h1>{category.name}</h1>
        <p>{category.description}</p>
      </header>
      <section className="page-section" aria-label={`${category.name} list`}>
        <ToolGrid tools={tools} headingLevel={2} />
      </section>
    </main>
  )
}
