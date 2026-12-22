import { SITE_NAME } from "@/config/site"
import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage, truncate } from "@/lib/seo/og-image"
import { getCategory } from "@/tools/categories"
import { liveToolCount } from "@/tools/registry"

export { generateStaticParams } from "./page"

export const alt = `${SITE_NAME}: free online file tools`
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function Image({ params }: { params: Promise<{ category: string }> }) {
  const category = getCategory((await params).category)
  if (!category) return renderOgImage({ title: "File tools" })

  const live = liveToolCount(category.id)
  return renderOgImage({
    eyebrow: live > 0 ? `${live} free ${live === 1 ? "tool" : "tools"}` : "Coming soon",
    title: category.name,
    subtitle: truncate(category.description, 120),
    tint: category.tint,
    badges: ["Free", "No sign-up", "Private"],
  })
}
