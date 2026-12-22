import type { MetadataRoute } from "next"
import { isIndexingEnabled, SITE_URL } from "@/config/site"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Framework internals and API routes have nothing to index.
      disallow: ["/api/"],
    },
    ...(isIndexingEnabled ? { sitemap: `${SITE_URL}/sitemap.xml`, host: SITE_URL } : {}),
  }
}
