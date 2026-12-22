import { readFile } from "node:fs/promises"
import { unzipSync } from "fflate"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { expect, test, type Page } from "@playwright/test"
import { readImageSize } from "../../src/lib/images/dimensions"

async function makePdf(pages: number, label = "Page") {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (let i = 0; i < pages; i++) {
    doc.addPage([400, 600]).drawText(`${label} ${i + 1}`, { x: 50, y: 500, size: 24, font })
  }
  return Buffer.from(await doc.save())
}

const pdfFile = async (name: string, pages: number, label = "Page") => ({
  name,
  mimeType: "application/pdf",
  buffer: await makePdf(pages, label),
})

/** First text item and rotation of every page, as a reader sees them. */
async function readPages(bytes: Buffer) {
  const pdf = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise
  const pages = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n)
    const text = (await page.getTextContent()).items
      .map((item) => ("str" in item ? item.str : ""))
      .filter((s) => s.trim())
    pages.push({ text, rotate: page.rotate })
  }
  return pages
}

async function openTool(page: Page, url: string) {
  await page.goto(url)
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
}

async function download(page: Page, name: string | RegExp) {
  const pending = page.waitForEvent("download")
  await page.getByRole("button", { name }).click()
  const file = await pending
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) }
}

test("merge: files are joined in the order chosen", async ({ page }) => {
  await openTool(page, "/tools/pdf/merge-pdf")
  await page
    .getByTestId("file-input")
    .setInputFiles([await pdfFile("a.pdf", 1, "A"), await pdfFile("b.pdf", 2, "B")])
  await expect(page.locator(".file-queue li")).toHaveCount(2)
  await page.getByRole("button", { name: "Move b.pdf up" }).click()
  await expect(page.locator(".file-queue li").first()).toContainText("b.pdf")
  await page.getByRole("button", { name: "Merge PDFs" }).click()

  const { name, bytes } = await download(page, "Download merged.pdf")
  expect(name).toBe("merged.pdf")
  expect((await readPages(bytes)).map((p) => p.text[0])).toEqual(["B 1", "B 2", "A 1"])
})

test("split: extract pages, or one file per range as a ZIP", async ({ page }) => {
  await openTool(page, "/tools/pdf/split-pdf")
  await page.getByTestId("file-input").setInputFiles(await pdfFile("report.pdf", 4))
  await page.getByLabel("Pages", { exact: true }).fill("3, 1")
  await page.getByRole("button", { name: "Split PDF" }).click()
  const extracted = await download(page, "Download report-extracted.pdf")
  expect((await readPages(extracted.bytes)).map((p) => p.text[0])).toEqual(["Page 3", "Page 1"])

  await page.getByLabel("What to do").selectOption("ranges")
  await page.getByLabel("Pages", { exact: true }).fill("1-2, 4")
  await page.getByRole("button", { name: "Split PDF" }).click()
  const zip = await download(page, "Download all (ZIP)")
  expect(Object.keys(unzipSync(new Uint8Array(zip.bytes))).sort()).toEqual([
    "report-page-4.pdf",
    "report-pages-1-2.pdf",
  ])

  await page.getByLabel("Pages", { exact: true }).fill("9")
  await page.getByRole("button", { name: "Split PDF" }).click()
  await expect(page.locator(".error-summary")).toContainText(
    "Page 9 doesn’t exist: this PDF has 4 pages.",
  )
})

test("organize: thumbnails, then reorder, turn and remove pages", async ({ page }) => {
  await openTool(page, "/tools/pdf/organize-pdf")
  await page.getByTestId("file-input").setInputFiles(await pdfFile("deck.pdf", 3))
  const cards = page.getByTestId("page-card")
  await expect(cards).toHaveCount(3)
  // Thumbnails are drawn by PDF.js in the browser.
  await expect(cards.locator("img")).toHaveCount(3)

  await page.getByRole("button", { name: "Move Page 3 earlier" }).click()
  await page.getByRole("button", { name: "Rotate Page 1 clockwise" }).click()
  await page.getByRole("button", { name: "Remove Page 2" }).click()
  await expect(page.getByText("Pages: 2 of 3 kept")).toBeVisible()
  await page.getByRole("button", { name: "Save PDF" }).click()

  const { bytes } = await download(page, "Download deck-organized.pdf")
  const pages = await readPages(bytes)
  expect(pages.map((p) => p.text[0])).toEqual(["Page 1", "Page 3"])
  expect(pages.map((p) => p.rotate)).toEqual([90, 0])
})

test("rotate, number and watermark pages", async ({ page }) => {
  await openTool(page, "/tools/pdf/rotate-pdf")
  await page.getByTestId("file-input").setInputFiles(await pdfFile("scan.pdf", 2))
  await page.getByRole("button", { name: "Rotate PDF" }).click()
  const rotated = await download(page, "Download scan-rotated.pdf")
  expect((await readPages(rotated.bytes)).map((p) => p.rotate)).toEqual([90, 90])

  await openTool(page, "/tools/pdf/add-page-numbers")
  await page.getByTestId("file-input").setInputFiles(await pdfFile("doc.pdf", 2))
  await page.getByLabel("Style").selectOption("n-of-total")
  await page.getByRole("button", { name: "Add page numbers" }).click()
  const numbered = await download(page, "Download doc-numbered.pdf")
  expect((await readPages(numbered.bytes)).map((p) => p.text)).toEqual([
    ["Page 1", "1 of 2"],
    ["Page 2", "2 of 2"],
  ])

  await openTool(page, "/tools/pdf/add-watermark")
  await page.getByTestId("file-input").setInputFiles(await pdfFile("doc.pdf", 1))
  await page.getByLabel("Watermark text").fill("DRAFT")
  await page.getByRole("button", { name: "Add watermark" }).click()
  const marked = await download(page, "Download doc-watermarked.pdf")
  expect((await readPages(marked.bytes))[0].text).toContain("DRAFT")
})

test("images to PDF: one page per image, in order", async ({ page }) => {
  await openTool(page, "/tools/pdf/images-to-pdf")
  const png = async (w: number, h: number) =>
    Buffer.from(
      await page.evaluate(
        async ([w, h]) => {
          const canvas = new OffscreenCanvas(w, h)
          canvas.getContext("2d")!.fillRect(0, 0, w / 2, h)
          return Array.from(new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer()))
        },
        [w, h],
      ),
    )
  await page.getByTestId("file-input").setInputFiles([
    { name: "tall.png", mimeType: "image/png", buffer: await png(100, 200) },
    { name: "wide.png", mimeType: "image/png", buffer: await png(300, 100) },
  ])
  await page.getByRole("button", { name: "Create PDF" }).click()
  const { name, bytes } = await download(page, "Download images.pdf")
  expect(name).toBe("images.pdf")
  const doc = await PDFDocument.load(bytes)
  const sizes = doc.getPages().map((p) => p.getSize())
  expect(sizes[0].height).toBeGreaterThan(sizes[0].width) // portrait for the tall image
  expect(sizes[1].width).toBeGreaterThan(sizes[1].height) // landscape for the wide one
})

test("PDF to images: each page becomes a PNG at the chosen resolution", async ({ page }) => {
  await openTool(page, "/tools/pdf/pdf-to-images")
  await page.getByTestId("file-input").setInputFiles(await pdfFile("slides.pdf", 2))
  await page.getByLabel("Resolution").selectOption("72")
  await page.getByRole("button", { name: "Convert to images" }).click()
  await expect(page.locator(".result-list li")).toHaveCount(2)
  const zip = await download(page, "Download all (ZIP)")
  const files = unzipSync(new Uint8Array(zip.bytes))
  expect(Object.keys(files).sort()).toEqual(["slides-page-1.png", "slides-page-2.png"])
  expect(readImageSize(files["slides-page-1.png"], "png")).toEqual({ width: 400, height: 600 })
})

test("password-protected and damaged PDFs are refused clearly", async ({ page }) => {
  const encrypted = Buffer.from(
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\n3 0 obj<</Filter/Standard/V 1/R 2/O(x)/U(x)/P -4>>endobj\ntrailer<</Root 1 0 R/Encrypt 3 0 R>>\n%%EOF",
  )
  await openTool(page, "/tools/pdf/rotate-pdf")
  await page
    .getByTestId("file-input")
    .setInputFiles({ name: "secret.pdf", mimeType: "application/pdf", buffer: encrypted })
  await page.getByRole("button", { name: "Rotate PDF" }).click()
  await expect(page.locator(".error-summary")).toContainText(
    "secret.pdf is password-protected or encrypted",
  )

  await page.getByTestId("file-input").setInputFiles({
    name: "broken.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7 this is not really a PDF"),
  })
  await page.getByRole("button", { name: "Rotate PDF" }).click()
  await expect(page.locator(".error-summary")).toContainText("broken.pdf couldn't be opened")
})
