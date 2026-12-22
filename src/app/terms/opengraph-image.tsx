import { SITE_NAME } from "@/config/site"
import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/seo/og-image"

export const alt = `${SITE_NAME}: Terms of use`
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return renderOgImage({
    eyebrow: "Terms",
    title: "Terms of use",
    subtitle: "Short, readable terms for using Filemora's free file tools.",
    badges: ["Free", "No sign-up", "Private"],
  })
}
