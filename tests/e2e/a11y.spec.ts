import AxeBuilder from "@axe-core/playwright"
import { expect, test, type APIRequestContext, type Page } from "@playwright/test"

/**
 * Automated accessibility scan (axe-core, WCAG 2.1 A and AA rules). Automated checks find
 * roughly a third of real problems, so keyboard checks follow. One page of each kind.
 */
/** Every indexable page, plus pages crawlers don't see. */
async function allPages(request: APIRequestContext) {
  const xml = await (await request.get("/sitemap.xml")).text()
  const paths = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
  return [...paths, "/tools/document/docx-to-pdf", "/does-not-exist"]
}

async function expectNoViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze()
  const summary = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes
        .map((n) => n.target.join(" "))
        .slice(0, 5)
        .join("\n  ")}`,
  )
  expect(summary, `${label}\n${summary.join("\n")}`).toEqual([])
}

test("axe: no WCAG 2.2 A/AA violations on any page", async ({ page, request }) => {
  test.setTimeout(180_000)
  // Reduced motion shows scroll-reveal content at once, so axe sees final colours.
  await page.emulateMedia({ reducedMotion: "reduce" })
  for (const path of await allPages(request)) {
    await page.goto(path)
    await page.waitForLoadState("networkidle")
    await expectNoViolations(page, path)
  }
})

test("every page reflows at 320 CSS pixels (400% zoom) without sideways scrolling", async ({
  browser,
  request,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, baseURL })
  const page = await context.newPage()
  for (const path of await allPages(request)) {
    await page.goto(path)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0)
  }
  await context.close()
})

test("axe: the workspace with files and errors has no violations", async ({ page }) => {
  await page.goto("/tools/pdf/merge-pdf")
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
  await page.getByTestId("file-input").setInputFiles([
    { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\n") },
    { name: "b.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") },
  ])
  await expect(page.locator(".error-summary")).toBeVisible()
  await expect(page.getByText("a.pdf")).toBeVisible()
  await expectNoViolations(page, "workspace with files")
})

test("keyboard users can skip to content and reach the main navigation", async ({ page }) => {
  await page.goto("/")
  await page.keyboard.press("Tab")
  const skip = page.getByRole("link", { name: "Skip to content" })
  await expect(skip).toBeFocused()

  const allTools = page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "All tools" })
  for (
    let i = 0;
    i < 10 && !(await allTools.evaluate((el) => el === document.activeElement));
    i++
  ) {
    await page.keyboard.press("Tab")
  }
  await expect(allTools).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/tools$/)
})
