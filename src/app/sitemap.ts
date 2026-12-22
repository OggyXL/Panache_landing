import type { MetadataRoute } from "next"
import { isIndexingEnabled } from "@/config/site"
import { absoluteUrl } from "@/lib/seo/json-ld"
import { sitemapPaths } from "@/lib/seo/sitemap"

export default function sitemap(): MetadataRoute.Sitemap {
  // Preview and development builds are noindex, so they publish an empty sitemap.
  if (!isIndexingEnabled) return []

  return sitemapPaths().map((path) => ({
    url: absoluteUrl(path),
    changeFrequency: path === "/" || path.startsWith("/tools") ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path.startsWith("/tools") ? 0.8 : 0.3,
  }))
}
