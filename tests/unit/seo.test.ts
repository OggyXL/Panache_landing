import { afterEach, describe, expect, it, vi } from "vitest"

async function load(env: Record<string, string>) {
  vi.resetModules()
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
  return {
    ...(await import("@/lib/seo/metadata")),
    ...(await import("@/lib/seo/json-ld")),
  }
}

const PRODUCTION = {
  NODE_ENV: "production",
  NEXT_PUBLIC_ENABLE_INDEXING: "true",
  NEXT_PUBLIC_SITE_URL: "https://example.com",
}

afterEach(() => vi.unstubAllEnvs())

describe("buildMetadata", () => {
  it("sets canonical, Open Graph and an index robots rule", async () => {
    const { buildMetadata } = await load(PRODUCTION)
    const meta = buildMetadata({
      title: "Merge PDF",
      description: "D",
      path: "/tools/pdf/merge-pdf",
    })
    expect(meta.title).toBe("Merge PDF")
    expect(meta.alternates?.canonical).toBe("/tools/pdf/merge-pdf")
    expect(meta.openGraph?.title).toBe("Merge PDF | Filemora")
    expect(meta.robots).toMatchObject({ index: true, follow: true })
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" })
  })

  it("noindexes pages that ask for it, and everything when indexing is off", async () => {
    let { buildMetadata } = await load(PRODUCTION)
    expect(
      buildMetadata({ title: "T", description: "D", path: "/x", index: false }).robots,
    ).toMatchObject({
      index: false,
    })
    ;({ buildMetadata } = await load({ ...PRODUCTION, NEXT_PUBLIC_ENABLE_INDEXING: "false" }))
    expect(buildMetadata({ title: "T", description: "D", path: "/x" }).robots).toMatchObject({
      index: false,
    })
  })

  it("uses an absolute title for the homepage", async () => {
    const { buildMetadata } = await load(PRODUCTION)
    const meta = buildMetadata({ title: "Home", description: "D", path: "/", absoluteTitle: true })
    expect(meta.title).toEqual({ absolute: "Home" })
    expect(meta.openGraph?.title).toBe("Home")
  })
})

describe("JSON-LD", () => {
  it("builds breadcrumbs with absolute URLs", async () => {
    const { breadcrumbJsonLd } = await load(PRODUCTION)
    const data = breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "PDF tools", path: "/tools/pdf" },
    ])
    expect(data.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://example.com" },
      {
        "@type": "ListItem",
        position: 2,
        name: "PDF tools",
        item: "https://example.com/tools/pdf",
      },
    ])
  })

  it("links the website, organization and tools by @id", async () => {
    const { websiteJsonLd, organizationJsonLd, webApplicationJsonLd } = await load(PRODUCTION)
    const org = organizationJsonLd()
    expect(org).toMatchObject({ "@id": "https://example.com/#organization", name: "Filemora" })
    expect(websiteJsonLd().publisher).toEqual({ "@id": "https://example.com/#organization" })
    const app = webApplicationJsonLd({
      name: "Merge PDF",
      description: "D",
      path: "/tools/pdf/merge-pdf",
    })
    expect(app).toMatchObject({
      url: "https://example.com/tools/pdf/merge-pdf",
      offers: { "@type": "Offer", price: "0" },
      publisher: { "@id": "https://example.com/#organization" },
    })
  })

  it("escapes < so the data can't close its script tag", async () => {
    const { serializeJsonLd } = await load(PRODUCTION)
    const json = serializeJsonLd({ name: "</script><script>alert(1)</script>" })
    expect(json).not.toContain("<")
    expect(JSON.parse(json).name).toBe("</script><script>alert(1)</script>")
  })
})
