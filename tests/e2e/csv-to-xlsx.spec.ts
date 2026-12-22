import { readFile } from "node:fs/promises"
import { strFromU8, unzipSync } from "fflate"
import { expect, test } from "@playwright/test"

test("CSV to Excel: built in the browser, text kept exactly", async ({ page }) => {
  const uploads: string[] = []
  page.on("request", (r) => r.method() !== "GET" && uploads.push(r.url()))
  await page.goto("/tools/spreadsheet/csv-to-xlsx")
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
  await page.getByTestId("file-input").setInputFiles({
    name: "codes.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Code,Units\n007,1204\n=1+1,5\n"),
  })
  await page.getByRole("button", { name: "Convert to Excel" }).click()
  const pending = page.waitForEvent("download")
  await page.getByRole("button", { name: /Download codes\.xlsx/ }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe("codes.xlsx")
  const files = unzipSync(new Uint8Array(await readFile((await download.path())!)))
  const sheet = strFromU8(files["xl/worksheets/sheet1.xml"])
  expect(sheet).toContain(">007</t>")
  expect(sheet).toContain("<v>1204</v>")
  expect(sheet).toContain(">=1+1</t>")
  // Nothing was uploaded.
  expect(uploads.filter((u) => !u.includes("/api/client-errors"))).toEqual([])
})
