import { SITE_NAME } from "@/config/site"
import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage, truncate } from "@/lib/seo/og-image"
import { getCategoryById } from "@/tools/categories"
import { FORMATS } from "@/tools/formats"
import { getTool } from "@/tools/registry"

export { generateStaticParams } from "./page"

export const alt = `${SITE_NAME}: free online file tool that runs in your browser`
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

// Short format names for the chips: "Word (DOCX)" becomes "DOCX".
const shortLabel = (label: string) => label.match(/\(([^)]+)\)/)?.[1] ?? label

export default async function Image({
  params,
}: {
  params: Promise<{ category: string; tool: string }>
}) {
  const { category, tool: slug } = await params
  const tool = getTool(category, slug)
  if (!tool) return renderOgImage({ title: "File tools" })

  const cat = getCategoryById(tool.category)
  return renderOgImage({
    eyebrow: cat.name,
    title: tool.name,
    subtitle: truncate(tool.description, 110),
    tint: cat.tint,
    flow: {
      from: tool.inputs.map((f) => shortLabel(FORMATS[f].label)),
      to: tool.outputs.map((f) => shortLabel(FORMATS[f].label)),
    },
    badges:
      tool.processing === "browser" ? ["Free", "No upload", "No sign-up"] : ["Free", "No sign-up"],
  })
}
