import { expect, test, type Page } from "@playwright/test"

const PDF = { name: "report.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\n%…") }
const PNG_AS_PDF = {
  name: "photo.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
}

/** Open a tool page and wait until the dropzone is interactive (hydrated). */
async function openTool(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
}

function chooseButton(page: Page) {
  return page.getByRole("button", { name: /Choose (files|a file)/ })
}

test("mouse: the button opens the file picker and the file is queued", async ({ page }) => {
  await openTool(page, "/tools/pdf/merge-pdf")
  const chooser = page.waitForEvent("filechooser")
  await chooseButton(page).click()
  await (await chooser).setFiles(PDF)
  const queue = page.locator(".file-queue")
  await expect(queue).toContainText("report.pdf")
  await expect(queue).toContainText("PDF")
  await expect(page.getByTestId("workspace-status")).toHaveText("1 file added.")
})

for (const key of ["Enter", "Space"]) {
  test(`keyboard: ${key} on the focused button opens the file picker`, async ({ page }) => {
    await openTool(page, "/tools/pdf/merge-pdf")
    // Start listening first: Playwright turns on file-picker interception asynchronously,
    // and a key press is fast enough to beat it.
    const chooser = page.waitForEvent("filechooser", { timeout: 5000 })
    await chooseButton(page).focus()
    await expect(chooseButton(page)).toBeFocused()
    await page.keyboard.press(key)
    expect((await chooser).isMultiple()).toBe(true)
  })
}

test("touch: tapping the button opens the file picker", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, baseURL })
  const page = await context.newPage()
  await openTool(page, "/tools/image/resize-image")
  const chooser = page.waitForEvent("filechooser")
  await chooseButton(page).tap()
  await (
    await chooser
  ).setFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: PNG_AS_PDF.buffer,
  })
  await expect(page.locator(".file-queue")).toContainText("photo.png")
  await context.close()
})

test("drag and drop adds files", async ({ page }) => {
  await openTool(page, "/tools/pdf/merge-pdf")
  const dataTransfer = await page.evaluateHandle(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(["%PDF-1.4\n"], "dropped.pdf", { type: "application/pdf" }))
    return dt
  })
  const zone = page.getByTestId("dropzone")
  await zone.dispatchEvent("dragenter", { dataTransfer })
  await expect(zone).toHaveAttribute("data-dragging", "true")
  await zone.dispatchEvent("drop", { dataTransfer })
  await expect(zone).not.toHaveAttribute("data-dragging")
  await expect(page.locator(".file-queue")).toContainText("dropped.pdf")
})

test("files over the size limit are rejected with a clear message", async ({ page }) => {
  await openTool(page, "/tools/data/json-formatter")
  await page.getByTestId("file-input").setInputFiles({
    name: "huge.json",
    mimeType: "application/json",
    buffer: Buffer.alloc(11 * 1024 * 1024, 0x20),
  })
  await expect(page.locator(".error-summary")).toContainText(
    "huge.json is 11 MB. This tool accepts files up to 10 MB.",
  )
  await expect(page.locator(".file-queue")).toHaveCount(0)
})

test("files that aren't really the right format are rejected", async ({ page }) => {
  await openTool(page, "/tools/pdf/merge-pdf")
  await page.getByTestId("file-input").setInputFiles(PNG_AS_PDF)
  await expect(page.locator(".error-summary")).toContainText(
    "photo.pdf is in PNG format. This tool accepts PDF.",
  )
  await expect(page.locator(".file-queue")).toHaveCount(0)
})

// A planned, one-file tool (Phase 7) and a file it accepts.
const PLANNED_TOOL = "/tools/archive/extract-zip"
const ZIP = {
  name: "letter.zip",
  mimeType: "application/zip",
  buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0, 0, 0]),
}

test("one-file tools stop accepting files once full, until one is removed", async ({ page }) => {
  await openTool(page, PLANNED_TOOL)
  await page.getByTestId("file-input").setInputFiles(ZIP)
  await expect(page.locator(".file-queue")).toContainText("letter.zip")
  await expect(chooseButton(page)).toBeDisabled()

  await page.getByRole("button", { name: "Remove letter.zip" }).click()
  await expect(page.locator(".file-queue")).toHaveCount(0)
  await expect(chooseButton(page)).toBeEnabled()
  await expect(page.getByTestId("workspace-status")).toHaveText("letter.zip removed.")
})

test("single-file tools replace the file when another is chosen", async ({ page }) => {
  await openTool(page, "/tools/pdf/rotate-pdf")
  await page.getByTestId("file-input").setInputFiles(PDF)
  await expect(page.locator(".file-queue")).toContainText("report.pdf")
  await page.getByTestId("file-input").setInputFiles({ ...PDF, name: "second.pdf" })
  await expect(page.locator(".file-queue li")).toHaveCount(1)
  await expect(page.locator(".file-queue")).toContainText("second.pdf")
  await expect(page.locator(".error-summary")).toHaveCount(0)
})

test("planned tools say so and can't be run", async ({ page }) => {
  await openTool(page, PLANNED_TOOL)
  await expect(page.getByText("This tool is still being built.")).toBeVisible()
  await page.getByTestId("file-input").setInputFiles(ZIP)
  await expect(page.getByRole("button", { name: "Available soon" })).toBeDisabled()
})
