import { readFile } from "node:fs/promises"
import path from "node:path"
import { PDFDocument } from "pdf-lib"
import { expect, test } from "@playwright/test"

const FIXTURES = path.resolve(__dirname, "../fixtures/office")

/** Office conversion needs LibreOffice on the API side; skip where the deployment has none. */
test.beforeEach(async ({ request }) => {
  const res = await request.get("http://localhost:8090/api/v1/tools")
  const tools = (await res.json()) as { tools: { toolId: string; enabled: boolean }[] }
  test.skip(
    !tools.tools.find((t) => t.toolId === "docx-to-pdf")?.enabled,
    "LibreOffice isn't installed here",
  )
})

test("Word to PDF: asks before uploading, converts, and deletes on request", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/document/docx-to-pdf")
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
  await page.getByTestId("file-input").setInputFiles(path.join(FIXTURES, "document.docx"))

  const panel = page.locator(".server-processing")
  await expect(panel).toContainText("This conversion needs our servers")
  const run = panel.getByRole("button", { name: "Convert to PDF" })
  await expect(run).toBeDisabled()
  await panel.getByLabel("Upload and process on your servers").check()
  await run.click()

  const result = panel.getByRole("button", { name: "Download document.pdf" })
  await expect(result).toBeVisible({ timeout: 90_000 })
  const pending = page.waitForEvent("download")
  await result.click()
  const download = await pending
  expect(download.suggestedFilename()).toBe("document.pdf")
  const pdf = await PDFDocument.load(await readFile((await download.path())!))
  expect(pdf.getPageCount()).toBe(2)

  await panel.getByRole("button", { name: "Delete from our servers now" }).click()
  await expect(page.getByTestId("workspace-status")).toHaveText(
    "Your files were deleted from our servers.",
  )
})

test("Excel to CSV: one file per sheet", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/tools/spreadsheet/xlsx-to-csv")
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
  await page.getByTestId("file-input").setInputFiles(path.join(FIXTURES, "workbook.xlsx"))
  const panel = page.locator(".server-processing")
  await panel.getByLabel("Upload and process on your servers").check()
  await panel.getByRole("button", { name: "Convert to CSV" }).click()
  await expect(panel.getByRole("button", { name: "Download workbook-Notes.csv" })).toBeVisible({
    timeout: 90_000,
  })
  await expect(
    panel.getByRole("button", { name: "Download workbook-Sales 2026.csv" }),
  ).toBeVisible()
})

test("a spreadsheet renamed to .docx is refused in the browser", async ({ page }) => {
  await page.goto("/tools/document/docx-to-pdf")
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
  await page.getByTestId("file-input").setInputFiles({
    name: "not-really.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: Buffer.from("plain text, not a ZIP package"),
  })
  await expect(page.locator(".error-summary")).toContainText("not-really.docx")
  await expect(page.locator(".server-processing")).toHaveCount(0)
})
