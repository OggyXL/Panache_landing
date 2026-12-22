import { SITE_NAME } from "@/config/site"
import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/seo/og-image"

export const alt = `${SITE_NAME}: About Filemora`
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return renderOgImage({
    eyebrow: "Our story",
    title: "About Filemora",
    subtitle:
      "Simple, private tools for everyday file jobs, processed in your browser wherever possible.",
    badges: ["Free", "No sign-up", "Private"],
  })
}
