import { readFile, writeFile } from "node:fs/promises"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { expect, test } from "@playwright/test"

/** A real PDF padded past the 100 MB browser limit with an unused stream. */
async function largePdf() {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  doc.addPage([300, 300]).drawText("Big", { x: 20, y: 200, size: 24, font })
  doc.context.register(doc.context.stream(new Uint8Array(101 * 1024 * 1024)))
  return Buffer.from(await doc.save({ useObjectStreams: false }))
}

test("files too large for the browser go to the server, only with consent", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000)
  await page.goto("/tools/pdf/rotate-pdf")
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
  const buffer = await largePdf()
  expect(buffer.length).toBeGreaterThan(100 * 1024 * 1024)

  // Playwright passes files over 50 MB by path.
  const file = testInfo.outputPath("huge.pdf")
  await writeFile(file, buffer)
  await page.getByTestId("file-input").setInputFiles(file)
  const panel = page.locator(".server-processing")
  await expect(panel).toContainText("too large to process safely in your browser")
  await expect(panel).toContainText("deleted automatically within 24 hours")

  // Nothing runs until the visitor agrees.
  const run = panel.getByRole("button", { name: "Rotate PDF" })
  await expect(run).toBeDisabled()
  await panel.getByLabel("Upload and process on your servers").check()
  await run.click()

  const result = panel.getByRole("button", { name: "Download huge-rotated.pdf" })
  await expect(result).toBeVisible({ timeout: 120_000 })
  const pending = page.waitForEvent("download")
  await result.click()
  const download = await pending
  expect(download.suggestedFilename()).toBe("huge-rotated.pdf")
  const rotated = await PDFDocument.load(await readFile((await download.path())!))
  expect(rotated.getPage(0).getRotation().angle).toBe(90)

  await panel.getByRole("button", { name: "Delete from our servers now" }).click()
  await expect(page.getByTestId("workspace-status")).toHaveText(
    "Your files were deleted from our servers.",
  )
})
