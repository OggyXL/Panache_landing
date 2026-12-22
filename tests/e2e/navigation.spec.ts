import { expect, test } from "@playwright/test"

test("homepage category cards open their category pages", async ({ page }) => {
  await page.goto("/")
  await page.locator(".category-card", { hasText: "PDF tools" }).click()
  await expect(page).toHaveURL(/\/tools\/pdf$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("PDF tools")
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("All tools")
})

test("the tools directory lists every category and links nothing that isn't live", async ({
  page,
}) => {
  await page.goto("/tools")
  for (const name of [
    "PDF tools",
    "Image tools",
    "Document tools",
    "Spreadsheet tools",
    "Data tools",
    "Archive tools",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible()
  }
  // Planned tools are shown as "Coming soon" and are not links; live tools are links.
  const plannedCard = page.locator(".tool-card", { hasText: "Extract ZIP" })
  await expect(plannedCard).toContainText("Coming soon")
  await expect(page.locator('a.tool-card[href="/tools/archive/extract-zip"]')).toHaveCount(0)
  await expect(page.locator('a.tool-card[href="/tools/pdf/merge-pdf"]')).toHaveCount(1)
})

test("breadcrumbs lead back up from a tool page", async ({ page }) => {
  await page.goto("/tools/data/json-to-yaml")
  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" })
  await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText("JSON to YAML")
  await breadcrumb.getByRole("link", { name: "Data tools" }).click()
  await expect(page).toHaveURL(/\/tools\/data$/)
})
