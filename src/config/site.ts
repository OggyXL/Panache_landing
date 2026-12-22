/** The public production address. Override with NEXT_PUBLIC_SITE_URL (for example, a custom domain). */
export const PRODUCTION_URL = "https://filemora.vercel.app"

const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL
const vercelProductionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL

export const SITE_URL = (
  configuredSiteUrl ||
  (vercelProductionUrl ? `https://${vercelProductionUrl}` : "") ||
  (process.env.NODE_ENV === "production" ? PRODUCTION_URL : "http://localhost:3000")
).replace(/\/$/, "")

export const SITE_NAME = "Filemora"
export const SITE_TAGLINE = "Free, private online file tools"
export const SITE_DESCRIPTION =
  "Filemora: free, private file tools that run in your browser. Format JSON and convert JSON, YAML, CSV and TSV, with PDF and image tools on the way."
export const SITE_KEYWORDS = [
  "Filemora",
  "online file tools",
  "free file converter",
  "merge PDF",
  "split PDF",
  "PDF tools",
  "image converter",
  "resize image",
  "JSON formatter",
  "JSON to YAML",
  "CSV to TSV",
  "browser-based file tools",
  "private file converter",
]
export const BRAND_COLOR = "#5b52df"

/**
 * Search indexing is on for the Vercel production deployment, and off for previews, local
 * development and `next build` on other machines. NEXT_PUBLIC_ENABLE_INDEXING forces it:
 * "true" turns it on for any production build, "false" turns it off everywhere.
 */
const indexingFlag = process.env.NEXT_PUBLIC_ENABLE_INDEXING
export const isIndexingEnabled =
  process.env.NODE_ENV === "production" &&
  (indexingFlag === "true" || (indexingFlag !== "false" && process.env.VERCEL_ENV === "production"))
