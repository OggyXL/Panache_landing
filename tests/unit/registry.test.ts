import { describe, expect, it } from "vitest"
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH, fullTitle } from "@/lib/seo/metadata"
import { sitemapPaths } from "@/lib/seo/sitemap"
import { CATEGORIES, categoryPath } from "@/tools/categories"
import { FORMATS } from "@/tools/formats"
import {
  TOOLS,
  getTool,
  getToolContent,
  isCategoryLive,
  liveTools,
  relatedTools,
  toolPath,
} from "@/tools/registry"
import { CATEGORY_IDS } from "@/tools/types"

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

describe("tool registry", () => {
  it("has unique ids and unique URLs", () => {
    const ids = TOOLS.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    const paths = TOOLS.map(toolPath)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it("uses lowercase, hyphenated slugs and known categories", () => {
    for (const tool of TOOLS) {
      expect(tool.slug, tool.id).toMatch(SLUG)
      expect(tool.id, tool.id).toMatch(SLUG)
      expect(CATEGORY_IDS, tool.id).toContain(tool.category)
    }
  })

  it("keeps titles within 60 characters and descriptions within 160, all unique", () => {
    const pages = [
      ...TOOLS.map((t) => ({ id: t.id, title: t.title, description: t.description })),
      ...CATEGORIES.map((c) => ({ id: c.id, title: c.title, description: c.description })),
    ]
    for (const page of pages) {
      expect(fullTitle(page.title).length, `${page.id} title`).toBeLessThanOrEqual(MAX_TITLE_LENGTH)
      expect(page.description.length, `${page.id} description`).toBeLessThanOrEqual(
        MAX_DESCRIPTION_LENGTH,
      )
      expect(page.description.length, `${page.id} description`).toBeGreaterThan(50)
    }
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length)
    expect(new Set(pages.map((p) => p.description)).size).toBe(pages.length)
  })

  it("gives every tool known formats and positive limits", () => {
    for (const tool of TOOLS) {
      expect(tool.inputs.length, tool.id).toBeGreaterThan(0)
      expect(tool.outputs.length, tool.id).toBeGreaterThan(0)
      for (const format of [...tool.inputs, ...tool.outputs]) expect(FORMATS).toHaveProperty(format)
      expect(tool.limits.maxBytes, tool.id).toBeGreaterThan(0)
      expect(tool.limits.maxFiles, tool.id).toBeGreaterThanOrEqual(1)
    }
  })

  it("has page content for every live tool", () => {
    for (const tool of liveTools()) {
      const content = getToolContent(tool)
      expect(content, `${tool.id} needs src/tools/${tool.id}/content.ts`).toBeDefined()
      expect(content!.steps.length, tool.id).toBeGreaterThan(0)
      expect(content!.faq.length, tool.id).toBeGreaterThan(0)
    }
  })

  it("has no audio or video categories, formats or tools", () => {
    const outOfScope = /audio|video|mp3|mp4|wav|aac|flac|ogg|mkv|avi|mov|webm|wmv|mpeg/
    const keys = [...CATEGORY_IDS, ...Object.keys(FORMATS), ...TOOLS.map((t) => t.id)]
    for (const key of keys) expect(key).not.toMatch(outOfScope)
  })
})

describe("lookups", () => {
  it("finds a tool by category and slug, and nothing for unknown ones", () => {
    expect(getTool("pdf", "merge-pdf")?.id).toBe("merge-pdf")
    expect(getTool("image", "merge-pdf")).toBeUndefined()
    expect(getTool("nope", "merge-pdf")).toBeUndefined()
    expect(getTool("pdf", "nope")).toBeUndefined()
  })

  it("only relates live tools from the same category, never the tool itself", () => {
    for (const tool of TOOLS) {
      for (const other of relatedTools(tool)) {
        expect(other.status).toBe("live")
        expect(other.category).toBe(tool.category)
        expect(other.id).not.toBe(tool.id)
      }
    }
  })
})

describe("sitemap paths", () => {
  it("lists static pages plus live categories and live tools only", () => {
    const paths = sitemapPaths()
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths).toEqual(expect.arrayContaining(["/", "/tools", "/privacy", "/terms", "/help"]))
    for (const category of CATEGORIES) {
      expect(paths.includes(categoryPath(category))).toBe(isCategoryLive(category))
    }
    for (const tool of TOOLS) {
      expect(paths.includes(toolPath(tool))).toBe(tool.status === "live")
    }
  })
})
