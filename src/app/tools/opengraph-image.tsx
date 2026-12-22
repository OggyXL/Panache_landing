import { SITE_NAME } from "@/config/site"
import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/seo/og-image"

export const alt = `${SITE_NAME}: All file tools`
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return renderOgImage({
    eyebrow: "Browse every tool",
    title: "All file tools",
    subtitle:
      "JSON, YAML, CSV and TSV tools today, with PDF, image, document and archive tools on the way.",
    badges: ["Free", "No sign-up", "Private"],
  })
}
