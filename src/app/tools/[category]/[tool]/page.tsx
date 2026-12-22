import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { LockKeyhole, Server } from "lucide-react"
import { Breadcrumbs } from "@/components/layout/Breadcrumbs"
import { FaqSection } from "@/components/seo/FaqSection"
import { JsonLd } from "@/components/seo/JsonLd"
import { ToolGrid } from "@/components/tools/ToolCard"
import { ToolWorkspaceFor } from "@/tools/workspaces"
import { webApplicationJsonLd } from "@/lib/seo/json-ld"
import { buildMetadata } from "@/lib/seo/metadata"
import { formatBytes } from "@/lib/files/format-bytes"
import { categoryPath, getCategoryById } from "@/tools/categories"
import { formatLabels } from "@/tools/formats"
import { TOOLS, getTool, getToolContent, isLive, relatedTools, toolPath } from "@/tools/registry"

export function generateStaticParams() {
  return TOOLS.filter((tool) => tool.status !== "disabled").map((tool) => ({
    category: getCategoryById(tool.category).slug,
    tool: tool.slug,
  }))
}

export async function generateMetadata({
  params,
}: PageProps<"/tools/[category]/[tool]">): Promise<Metadata> {
  const { category, tool: slug } = await params
  const tool = getTool(category, slug)
  if (!tool) return {}
  return buildMetadata({
    title: tool.title,
    description: tool.description,
    path: toolPath(tool),
    // Planned tools have a page for development and testing, but stay out of search results.
    index: isLive(tool),
  })
}

export default async function ToolPage({ params }: PageProps<"/tools/[category]/[tool]">) {
  const { category: categorySlug, tool: slug } = await params
  const tool = getTool(categorySlug, slug)
  if (!tool) notFound()

  const category = getCategoryById(tool.category)
  const content = getToolContent(tool)
  const related = relatedTools(tool)
  const { maxBytes, maxFiles, maxPages, maxPixels } = tool.limits

  return (
    <main id="main-content" className="page">
      <Breadcrumbs
        crumbs={[
          { name: "All tools", path: "/tools" },
          { name: category.name, path: categoryPath(category) },
          { name: tool.name, path: toolPath(tool) },
        ]}
      />
      {isLive(tool) && (
        <JsonLd
          data={webApplicationJsonLd({
            name: tool.name,
            description: tool.description,
            path: toolPath(tool),
            inputs: tool.inputs.map((f) => f.toUpperCase()),
            outputs: tool.outputs.map((f) => f.toUpperCase()),
          })}
        />
      )}

      <header className="page-hero">
        <h1>{tool.name}</h1>
        <p>{content?.intro ?? tool.description}</p>
      </header>

      <ToolWorkspaceFor tool={tool} />

      <section className="page-section tool-facts" aria-labelledby="facts-heading">
        <h2 id="facts-heading">What it accepts</h2>
        <dl>
          <div>
            <dt>Input</dt>
            <dd>{formatLabels(tool.inputs)}</dd>
          </div>
          <div>
            <dt>Output</dt>
            <dd>{formatLabels(tool.outputs)}</dd>
          </div>
          <div>
            <dt>File size</dt>
            <dd>Up to {formatBytes(maxBytes)} per file</dd>
          </div>
          <div>
            <dt>Files</dt>
            <dd>{maxFiles > 1 ? `Up to ${maxFiles} at once` : "One at a time"}</dd>
          </div>
          {maxPages && (
            <div>
              <dt>Pages</dt>
              <dd>Up to {maxPages}</dd>
            </div>
          )}
          {maxPixels && (
            <div>
              <dt>Image size</dt>
              <dd>Up to {Math.round(maxPixels / 1_000_000)} megapixels</dd>
            </div>
          )}
        </dl>
        <p className="tool-privacy">
          {tool.processing === "browser" ? (
            <>
              <LockKeyhole size={16} aria-hidden="true" /> Processed in your browser. Your files are
              never uploaded.
            </>
          ) : (
            <>
              <Server size={16} aria-hidden="true" /> This tool will process files on our servers.
              Before it opens, this page and the <Link href="/privacy">privacy policy</Link> will
              say exactly how long files are kept.
            </>
          )}
        </p>
      </section>

      {content && content.steps.length > 0 && (
        <section className="page-section" aria-labelledby="steps-heading">
          <h2 id="steps-heading">How to use {tool.name}</h2>
          <ol className="steps">
            {content.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
      )}

      {content && content.caveats.length > 0 && (
        <section className="page-section" aria-labelledby="caveats-heading">
          <h2 id="caveats-heading">Good to know</h2>
          <ul className="caveats">
            {content.caveats.map((caveat) => (
              <li key={caveat}>{caveat}</li>
            ))}
          </ul>
        </section>
      )}

      {content && <FaqSection faq={content.faq} />}

      {related.length > 0 && (
        <section className="page-section" aria-labelledby="related-heading">
          <h2 id="related-heading">Related tools</h2>
          <ToolGrid tools={related} />
        </section>
      )}
    </main>
  )
}
