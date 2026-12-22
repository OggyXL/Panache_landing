import { SITE_NAME } from "@/config/site"
import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/seo/og-image"

export const alt = `${SITE_NAME}: Help and answers`
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return renderOgImage({
    eyebrow: "Help centre",
    title: "Help and answers",
    subtitle:
      "How to use Filemora, what to do when a file is rejected, and answers about privacy and limits.",
    badges: ["Free", "No sign-up", "Private"],
  })
}
