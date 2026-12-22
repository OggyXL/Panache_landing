import type { Metadata } from "next"
import { SITE_NAME, isIndexingEnabled } from "@/config/site"

export const TITLE_SUFFIX = ` | ${SITE_NAME}`
export const MAX_TITLE_LENGTH = 60
export const MAX_DESCRIPTION_LENGTH = 160

type MetadataInput = {
  /** Page title without the site suffix; the root layout's template adds it. */
  title: string
  description: string
  /** Path of the page, starting with "/". Becomes the canonical URL. */
  path: string
  /** false keeps the page out of search results even when indexing is enabled. */
  index?: boolean
  /** Use the title as given, without the site suffix (the homepage). */
  absoluteTitle?: boolean
}

/** The full <title> a page ends up with. */
export function fullTitle(title: string, absoluteTitle = false): string {
  return absoluteTitle ? title : `${title}${TITLE_SUFFIX}`
}

/** Title, description, canonical URL, Open Graph, Twitter card and robots for one page. */
export function buildMetadata({
  title,
  description,
  path,
  index = true,
  absoluteTitle = false,
}: MetadataInput): Metadata {
  const shownTitle = fullTitle(title, absoluteTitle)
  const indexable = index && isIndexingEnabled
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: shownTitle,
      description,
      url: path,
      locale: "en_US",
    },
    // Images come from the opengraph-image / twitter-image files of the route.
    twitter: { card: "summary_large_image", title: shownTitle, description },
    robots: {
      index: indexable,
      follow: true,
      googleBot: {
        index: indexable,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
  }
}
