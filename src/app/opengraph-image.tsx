import { SITE_NAME, SITE_TAGLINE } from "@/config/site"
import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/seo/og-image"

export const alt = `${SITE_NAME}: ${SITE_TAGLINE}`
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return renderOgImage({
    title: "Every file job, done in your browser",
    subtitle: "Format JSON and convert JSON, YAML, CSV and TSV. PDF and image tools coming soon.",
    badges: ["Free", "No sign-up", "Files stay on your device"],
  })
}
