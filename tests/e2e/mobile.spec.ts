import { devices, expect, test } from "@playwright/test"

test.use({ ...devices["Pixel 7"] })

for (const path of ["/", "/tools", "/tools/pdf/merge-pdf", "/privacy"]) {
  test(`on a phone ${path} fits the screen`, async ({ page }) => {
    await page.goto(path)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    await expect(page.locator("h1")).toBeVisible()
  })
}

test("on a phone the header button leads to all tools", async ({ page }) => {
  await page.goto("/")
  // The desktop navigation is hidden on phones; the header button stays.
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeHidden()
  await page.locator(".header-cta").click()
  await expect(page).toHaveURL(/\/tools$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All file tools")
})
