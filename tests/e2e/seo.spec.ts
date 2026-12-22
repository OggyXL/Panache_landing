import { expect, test, type APIRequestContext } from "@playwright/test"

/**
 * SEO checks on the production build, with indexing enabled (see playwright.config.ts).
 * Every page in the sitemap is crawled with JavaScript off: that is the HTML crawlers index.
 */

async function sitemapPaths(request: APIRequestContext) {
  const res = await request.get("/sitemap.xml")
  expect(res.ok()).toBe(true)
  const xml = await res.text()
  return [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
}

test("robots.txt allows crawling and points to the sitemap", async ({ request }) => {
  const res = await request.get("/robots.txt")
  expect(res.ok()).toBe(true)
  const body = await res.text()
  expect(body).toMatch(/Allow: \//)
  expect(body).toMatch(/Sitemap: .*\/sitemap\.xml/)
})

test("every sitemap page passes on-page SEO checks", async ({ browser, request, baseURL }) => {
  const paths = await sitemapPaths(request)
  expect(paths).toEqual(expect.arrayContaining(["/", "/tools", "/privacy", "/terms", "/help"]))

  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  const titles = new Map<string, string>()
  const descriptions = new Map<string, string>()

  for (const path of paths) {
    const res = await page.goto(path)
    expect(res?.status(), path).toBe(200)

    const title = await page.title()
    expect(title.length, `${path} title`).toBeGreaterThan(10)
    expect(title.length, `${path} title`).toBeLessThanOrEqual(60)
    expect(titles.get(title), `${path} duplicate title`).toBeUndefined()
    titles.set(title, path)

    const description = await page.locator('meta[name="description"]').getAttribute("content")
    expect(description?.length ?? 0, `${path} description`).toBeGreaterThan(50)
    expect(description!.length, `${path} description`).toBeLessThanOrEqual(160)
    expect(descriptions.get(description!), `${path} duplicate description`).toBeUndefined()
    descriptions.set(description!, path)

    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href")
    expect(canonical, `${path} canonical`).toBe(path === "/" ? baseURL : `${baseURL}${path}`)
    await expect(page.locator("h1"), `${path} must have one h1`).toHaveCount(1)
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute("content", /^index/)

    const types: string[] = []
    for (const script of await page.locator('script[type="application/ld+json"]').all()) {
      const json = JSON.parse((await script.textContent()) ?? "")
      expect(json["@context"], `${path} JSON-LD`).toBe("https://schema.org")
      types.push(json["@type"])
    }
    expect(types, `${path} JSON-LD`).toContain(path === "/" ? "WebSite" : "BreadcrumbList")
  }
  await context.close()
})

test("tools that are not live are noindexed and left out of the sitemap", async ({
  page,
  request,
}) => {
  const paths = await sitemapPaths(request)
  for (const path of ["/tools/document/docx-to-pdf", "/tools/archive"]) {
    expect(paths).not.toContain(path)
    const res = await page.goto(path)
    expect(res?.status(), path).toBe(200)
    await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute("content", /noindex/)
  }
})

test("unknown pages return a real 404 that works without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  for (const path of ["/nope", "/tools/nope", "/tools/pdf/nope", "/tools/image/merge-pdf"]) {
    const res = await page.goto(path)
    expect(res?.status(), path).toBe(404)
    await expect(page.locator("h1"), path).toHaveText("Page not found")
    const robots = await page
      .locator('meta[name="robots"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute("content") ?? ""))
    expect(robots.length, path).toBeGreaterThan(0)
    for (const content of robots) expect(content, path).toMatch(/noindex/)
  }
  await context.close()
})

test("the app icon is served", async ({ request }) => {
  const res = await request.get("/icon.svg")
  expect(res.ok()).toBe(true)
  expect(res.headers()["content-type"]).toContain("image/svg+xml")
})

test("security headers are set", async ({ request }) => {
  const headers = (await request.get("/")).headers()
  expect(headers["x-content-type-options"]).toBe("nosniff")
  expect(headers["x-frame-options"]).toBe("DENY")
  expect(headers["x-powered-by"]).toBeUndefined()
})

test("share images, the web manifest and llms.txt are served", async ({ page, request }) => {
  await page.goto("/tools/data/json-formatter")
  const ogImage = await page.locator('meta[property="og:image"]').getAttribute("content")
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  )
  const image = await request.get(new URL(ogImage!).pathname)
  expect(image.ok()).toBe(true)
  expect(image.headers()["content-type"]).toBe("image/png")

  // Each page has its own card, not the homepage one.
  expect(new URL(ogImage!).pathname).toBe("/tools/data/json-formatter/opengraph-image")
  await page.goto("/privacy")
  const privacyImage = await page.locator('meta[property="og:image"]').getAttribute("content")
  expect(new URL(privacyImage!).pathname).toBe("/privacy/opengraph-image")

  const manifest = await request.get("/manifest.webmanifest")
  expect((await manifest.json()).short_name).toBe("Filemora")

  const llms = await request.get("/llms.txt")
  expect(await llms.text()).toContain("/tools/data/json-formatter")
})
