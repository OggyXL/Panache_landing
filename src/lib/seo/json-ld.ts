import type {
  BreadcrumbList,
  CollectionPage,
  Organization,
  WebApplication,
  WebSite,
  WithContext,
} from "schema-dts"
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/config/site"

export type Crumb = { name: string; path: string }

export function absoluteUrl(path: string): string {
  return path === "/" ? SITE_URL : `${SITE_URL}${path}`
}

/** Stable @id values so entities on different pages refer to the same thing. */
const ORGANIZATION_ID = `${SITE_URL}/#organization`
const WEBSITE_ID = `${SITE_URL}/#website`

/** Raster logo for Google (at least 112×112, square). Generated into public/ by scripts/generate-icons.mjs. */
export const LOGO_PATH = "/logo-512.png"

export function breadcrumbJsonLd(crumbs: Crumb[]): WithContext<BreadcrumbList> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  }
}

export function organizationJsonLd(): WithContext<Organization> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(LOGO_PATH),
      width: "512",
      height: "512",
    },
    description: SITE_DESCRIPTION,
  }
}

export function websiteJsonLd(): WithContext<WebSite> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: SITE_NAME,
    alternateName: ["Filemora file tools", "filemora.vercel.app"],
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    inLanguage: "en",
    publisher: { "@id": ORGANIZATION_ID },
  }
}

/** Only for live tools: structured data must describe something the page really offers. */
export function webApplicationJsonLd(tool: {
  name: string
  description: string
  path: string
  inputs?: string[]
  outputs?: string[]
}): WithContext<WebApplication> {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${absoluteUrl(tool.path)}#app`,
    name: tool.name,
    description: tool.description,
    url: absoluteUrl(tool.path),
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires JavaScript and a modern web browser",
    isAccessibleForFree: true,
    inLanguage: "en",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    publisher: { "@id": ORGANIZATION_ID },
    isPartOf: { "@id": WEBSITE_ID },
    ...(tool.inputs?.length && tool.outputs?.length
      ? {
          featureList: [`Accepts ${tool.inputs.join(", ")}`, `Produces ${tool.outputs.join(", ")}`],
        }
      : {}),
  }
}

/** A list page (all tools, a category) and the live tools it links to. */
export function collectionPageJsonLd(page: {
  name: string
  description: string
  path: string
  items: { name: string; path: string }[]
}): WithContext<CollectionPage> {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: page.name,
    description: page.description,
    url: absoluteUrl(page.path),
    isPartOf: { "@id": WEBSITE_ID },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: page.items.length,
      itemListElement: page.items.map((item, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: item.name,
        url: absoluteUrl(item.path),
      })),
    },
  }
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so it can't close the tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c")
}
