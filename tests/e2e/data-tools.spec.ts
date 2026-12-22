import { readFile } from "node:fs/promises"
import path from "node:path"
import { expect, test, type Page } from "@playwright/test"

const FIXTURES = path.join(__dirname, "../fixtures/data")
const fixture = (name: string) => path.join(FIXTURES, name)

async function openTool(page: Page, url: string) {
  await page.goto(url)
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
}

const output = (page: Page) => page.getByTestId("text-output")

test("JSON formatter: paste, format, and see errors with line and column", async ({ page }) => {
  await openTool(page, "/tools/data/json-formatter")
  const input = page.getByLabel("JSON input")
  await input.fill('{"b":1,"a":[1,2]}')
  await page.getByLabel("Layout").selectOption("minify")
  await page.getByLabel("Sort keys alphabetically").check()
  await page.getByRole("button", { name: "Format JSON" }).click()
  await expect(output(page)).toHaveValue('{"a":[1,2],"b":1}')

  await input.fill('{\n  "a": tru\n}')
  await page.getByRole("button", { name: "Format JSON" }).click()
  await expect(page.locator(".error-summary")).toContainText("Line 2, column 8")
  await expect(output(page)).toHaveValue("")
})

test("JSON formatter: open a file and download the result", async ({ page }) => {
  await openTool(page, "/tools/data/json-formatter")
  await page.getByTestId("file-input").setInputFiles(fixture("valid.json"))
  await expect(page.getByLabel(/JSON input · valid\.json/)).toHaveValue(/"Ada"/)
  await page.getByRole("button", { name: "Format JSON" }).click()
  await expect(output(page)).toHaveValue(/\n {2}"name": "Ada"/)

  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download JSON" }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe("valid.json")
  const saved = await readFile((await file.path())!, "utf8")
  expect(JSON.parse(saved)).toEqual(JSON.parse(await readFile(fixture("valid.json"), "utf8")))
})

test("JSON formatter: rejects corrupt, empty and wrong-type files", async ({ page }) => {
  await openTool(page, "/tools/data/json-formatter")
  await page.getByTestId("file-input").setInputFiles(fixture("empty.json"))
  await expect(page.locator(".error-summary")).toContainText("empty.json is empty.")

  await page.getByTestId("file-input").setInputFiles(fixture("wrong-extension.png"))
  await expect(page.locator(".error-summary")).toContainText("This tool accepts JSON")

  await page.getByTestId("file-input").setInputFiles(fixture("corrupt.json"))
  await page.getByRole("button", { name: "Format JSON" }).click()
  await expect(page.locator(".error-summary")).toContainText("Trailing comma")
})

test("JSON to YAML and back gives the same data", async ({ page }) => {
  await openTool(page, "/tools/data/json-to-yaml")
  await page.getByTestId("file-input").setInputFiles(fixture("valid.json"))
  await page.getByRole("button", { name: "Convert to YAML" }).click()
  await expect(output(page)).toHaveValue(/name: Ada/)
  const yaml = await output(page).inputValue()

  await openTool(page, "/tools/data/yaml-to-json")
  await page.getByLabel("YAML input").fill(yaml)
  await page.getByRole("button", { name: "Convert to JSON" }).click()
  await expect(output(page)).not.toHaveValue("")
  expect(JSON.parse(await output(page).inputValue())).toEqual(
    JSON.parse(await readFile(fixture("valid.json"), "utf8")),
  )
})

test("YAML to JSON refuses custom tags", async ({ page }) => {
  await openTool(page, "/tools/data/yaml-to-json")
  await page.getByLabel("YAML input").fill("stack: !Ref MyStack\n")
  await page.getByRole("button", { name: "Convert to JSON" }).click()
  await expect(page.locator(".error-summary")).toContainText("Custom YAML tags aren't supported")
})

test("CSV to TSV keeps quoted commas and leading zeros", async ({ page }) => {
  await openTool(page, "/tools/data/csv-to-tsv")
  await page.getByTestId("file-input").setInputFiles(fixture("valid.csv"))
  await page.getByRole("button", { name: "Convert to TSV" }).click()
  await expect(output(page)).toHaveValue("name\tcity\nLovelace, Ada\tLondon\n007\t=1+1")
  await expect(page.locator(".result-note")).toHaveText("3 rows converted.")

  await page.getByLabel("Protect against spreadsheet formulas").check()
  await page.getByRole("button", { name: "Convert to TSV" }).click()
  await expect(output(page)).toHaveValue(/007\t"'=1\+1"/)

  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download TSV" }).click()
  expect((await download).suggestedFilename()).toBe("valid.tsv")
})

test("TSV to CSV quotes fields that contain commas", async ({ page }) => {
  await openTool(page, "/tools/data/tsv-to-csv")
  await page.getByTestId("file-input").setInputFiles(fixture("valid.tsv"))
  await page.getByRole("button", { name: "Convert to CSV" }).click()
  await expect(output(page)).toHaveValue('name,city\nAda,"London, UK"')
})

test("pasted input over the size limit is refused before processing", async ({ page }) => {
  await openTool(page, "/tools/data/json-formatter")
  const big = `"${"x".repeat(10 * 1024 * 1024)}"`
  await page.getByLabel("JSON input").evaluate((el, value) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!
    setter.call(el, value)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  }, big)
  await page.getByRole("button", { name: "Format JSON" }).click()
  await expect(page.locator(".error-summary")).toContainText("This tool accepts up to 10 MB")
})
