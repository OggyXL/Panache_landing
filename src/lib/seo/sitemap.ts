import { categoryPath } from "@/tools/categories"
import { CATEGORIES, isCategoryLive, liveTools, toolPath } from "@/tools/registry"

/** Text pages that are always indexable. */
export const STATIC_PATHS = ["/", "/tools", "/privacy", "/terms", "/help", "/about", "/pricing"]

/** Every indexable path: static pages, then categories and tools that are live. */
export function sitemapPaths(): string[] {
  return [
    ...STATIC_PATHS,
    ...CATEGORIES.filter(isCategoryLive).map(categoryPath),
    ...liveTools().map(toolPath),
  ]
}
