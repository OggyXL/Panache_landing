import { SITE_NAME } from "@/config/site"
import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/seo/og-image"

export const alt = `${SITE_NAME}: Your files stay yours`
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image() {
  return renderOgImage({
    eyebrow: "Privacy policy",
    title: "Your files stay yours",
    subtitle:
      "Browser tools process files on your device and never upload them. No tracking, no account.",
    badges: ["Free", "No sign-up", "Private"],
  })
}
