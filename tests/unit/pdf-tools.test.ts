import { PDFDocument, StandardFonts, degrees } from "pdf-lib"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { describe, expect, it } from "vitest"
import { jpegOrientation, orientationTurn } from "@/lib/images/exif"
import { addPageNumbers } from "@/tools/add-page-numbers/process"
import { addPageNumbersOptions } from "@/tools/add-page-numbers/schema"
import { addWatermark } from "@/tools/add-watermark/process"
import { addWatermarkOptions } from "@/tools/add-watermark/schema"
import { imagesToPdf } from "@/tools/images-to-pdf/process"
import { imagesToPdfOptions } from "@/tools/images-to-pdf/schema"
import { mergePdf } from "@/tools/merge-pdf/process"
import { organizePdf } from "@/tools/organize-pdf/process"
import { parsePageRanges, rangeIndexes } from "@/tools/pdf/ranges"
import type { PdfResult } from "@/tools/pdf/result"
import { runPdfTool } from "@/tools/pdf/runner"
import { rotatePdf } from "@/tools/rotate-pdf/process"
import { rotatePdfOptions } from "@/tools/rotate-pdf/schema"
import { splitPdf } from "@/tools/split-pdf/process"
import { splitPdfOptions } from "@/tools/split-pdf/schema"

const LIMITS = { maxBytes: 100 * 1024 * 1024, maxFiles: 20, maxPages: 500 }

/** A PDF whose pages say "<label> <n>"; rotations are applied per page. */
async function makePdf(pages: number, label = "Page", rotations: number[] = []) {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([400, 600])
    page.drawText(`${label} ${i + 1}`, { x: 50, y: 500, size: 20, font })
    if (rotations[i]) page.setRotation(degrees(rotations[i]))
  }
  return doc.save()
}

const input = async (
  pages: number,
  name = "doc.pdf",
  label = "Page",
  rotations: number[] = [],
) => ({
  name,
  bytes: await makePdf(pages, label, rotations),
})

function files(result: PdfResult) {
  if (!result.ok) throw new Error(result.error)
  return result.files
}

/** Text on each page, as PDF.js reads it, with positions as a reader shows them (top-left origin). */
async function readText(bytes: Uint8Array) {
  const pdf = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise
  const pages = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n)
    const viewport = page.getViewport({ scale: 1 })
    const content = await page.getTextContent()
    pages.push({
      width: viewport.width,
      height: viewport.height,
      rotate: page.rotate,
      items: content.items.flatMap((item) => {
        if (!("str" in item) || !item.str.trim()) return []
        const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5])
        return [{ text: item.str, x, y }]
      }),
    })
  }
  return pages
}

describe("page ranges", () => {
  it("parses single pages, ranges and open ends", () => {
    const parsed = parsePageRanges("1-3, 5; 8-", 10)
    expect(parsed).toEqual({
      ok: true,
      ranges: [
        { from: 1, to: 3 },
        { from: 5, to: 5 },
        { from: 8, to: 10 },
      ],
    })
    expect(rangeIndexes(parsed.ok ? parsed.ranges : [])).toEqual([0, 1, 2, 4, 7, 8, 9])
  })

  it.each([
    ["", /Enter the pages/],
    ["0", /start at 1/],
    ["12", /Page 12 doesn’t exist: this PDF has 10 pages/],
    ["5-2", /goes backwards/],
    ["a-b", /isn’t a page or range/],
  ])("explains %j", (text, message) => {
    const parsed = parsePageRanges(text, 10)
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) expect(parsed.error).toMatch(message)
  })
})

describe("merge", () => {
  it("joins files in order", async () => {
    const [merged] = files(
      await mergePdf([await input(2, "a.pdf", "A"), await input(1, "b.pdf", "B")], {}, LIMITS),
    )
    expect(merged.name).toBe("merged.pdf")
    const text = (await readText(merged.bytes)).map((p) => p.items.map((i) => i.text).join(""))
    expect(text).toEqual(["A 1", "A 2", "B 1"])
  })

  it("needs two files and respects the page limit", async () => {
    expect(await mergePdf([await input(1)], {}, LIMITS)).toMatchObject({ ok: false })
    const result = await mergePdf([await input(3), await input(3)], {}, { ...LIMITS, maxPages: 5 })
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/more than 5 pages/) })
  })

  it("refuses encrypted and damaged files", async () => {
    // A minimal PDF with an /Encrypt entry in its trailer.
    const encrypted = new TextEncoder().encode(
      "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\n3 0 obj<</Filter/Standard/V 1/R 2/O(x)/U(x)/P -4>>endobj\ntrailer<</Root 1 0 R/Encrypt 3 0 R>>\n%%EOF",
    )
    const result = await mergePdf(
      [{ name: "secret.pdf", bytes: encrypted }, await input(1)],
      {},
      LIMITS,
    )
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/password-protected/) })
    const damaged = await mergePdf(
      [{ name: "bad.pdf", bytes: new TextEncoder().encode("%PDF-1.7 nonsense") }, await input(1)],
      {},
      LIMITS,
    )
    expect(damaged).toMatchObject({
      ok: false,
      error: expect.stringMatching(/bad.pdf couldn't be opened/),
    })
  })
})

describe("split", () => {
  const opts = (o: object) => splitPdfOptions.parse(o)

  it("extracts chosen pages into one file", async () => {
    const [out] = files(
      await splitPdf([await input(5, "r.pdf")], opts({ pages: "4, 1-2" }), LIMITS),
    )
    expect(out.name).toBe("r-extracted.pdf")
    const text = (await readText(out.bytes)).map((p) => p.items[0].text)
    expect(text).toEqual(["Page 4", "Page 1", "Page 2"])
  })

  it("makes one file per range, or every N pages", async () => {
    const ranges = files(
      await splitPdf([await input(5, "r.pdf")], opts({ mode: "ranges", pages: "1-2, 5" }), LIMITS),
    )
    expect(ranges.map((f) => f.name)).toEqual(["r-pages-1-2.pdf", "r-page-5.pdf"])
    const every = files(
      await splitPdf([await input(5, "r.pdf")], opts({ mode: "every", every: 2 }), LIMITS),
    )
    expect(every.map((f) => f.name)).toEqual(["r-pages-1-2.pdf", "r-pages-3-4.pdf", "r-page-5.pdf"])
  })

  it("explains bad ranges", async () => {
    expect(await splitPdf([await input(3)], opts({ pages: "9" }), LIMITS)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/Page 9 doesn’t exist/),
    })
  })
})

describe("organize and rotate", () => {
  it("reorders, drops and turns pages", async () => {
    const [out] = files(
      await organizePdf(
        [await input(3, "o.pdf")],
        {
          pages: [
            { index: 2, rotate: 90 },
            { index: 0, rotate: 0 },
          ],
        },
        LIMITS,
      ),
    )
    const pages = await readText(out.bytes)
    expect(pages.map((p) => p.items[0].text)).toEqual(["Page 3", "Page 1"])
    expect(pages.map((p) => p.rotate)).toEqual([90, 0])
  })

  it("turns all pages or chosen ones, on top of existing rotation", async () => {
    const source = await input(3, "t.pdf", "Page", [0, 90, 0])
    const all = files(await rotatePdf([source], rotatePdfOptions.parse({ angle: "90" }), LIMITS))
    expect((await readText(all[0].bytes)).map((p) => p.rotate)).toEqual([90, 180, 90])
    const some = files(
      await rotatePdf(
        [source],
        rotatePdfOptions.parse({ angle: "180", which: "pages", pages: "3" }),
        LIMITS,
      ),
    )
    expect((await readText(some[0].bytes)).map((p) => p.rotate)).toEqual([0, 90, 180])
  })
})

describe("page numbers", () => {
  it("lands at the bottom centre as readers show it, even on rotated pages", async () => {
    const source = await input(4, "n.pdf", "Body", [0, 90, 180, 270])
    const [out] = files(await addPageNumbers([source], addPageNumbersOptions.parse({}), LIMITS))
    const pages = await readText(out.bytes)
    pages.forEach((page, i) => {
      const number = page.items.find((item) => item.text === String(i + 1))
      expect(number, `page ${i + 1}`).toBeDefined()
      // Near the bottom edge and roughly centred, in the reader's view.
      expect(page.height - number!.y, `page ${i + 1} from bottom`).toBeLessThan(40)
      expect(Math.abs(number!.x - page.width / 2), `page ${i + 1} centring`).toBeLessThan(15)
    })
  })

  it("supports formats, a start number and skipping the first page", async () => {
    const [out] = files(
      await addPageNumbers(
        [await input(3)],
        addPageNumbersOptions.parse({
          format: "n-of-total",
          start: 5,
          skipFirst: true,
          position: "top-right",
        }),
        LIMITS,
      ),
    )
    const pages = await readText(out.bytes)
    expect(pages[0].items.map((i) => i.text)).toEqual(["Page 1"])
    const label = pages[1].items.find((i) => i.text.includes("of"))!
    expect(label.text).toBe("5 of 6")
    expect(label.y).toBeLessThan(60)
    expect(label.x).toBeGreaterThan(pages[1].width / 2)
  })
})

describe("watermark", () => {
  it("stamps every page and refuses characters the PDF font can't draw", async () => {
    const [out] = files(
      await addWatermark([await input(2)], addWatermarkOptions.parse({ text: "DRAFT" }), LIMITS),
    )
    const pages = await readText(out.bytes)
    for (const page of pages) expect(page.items.map((i) => i.text)).toContain("DRAFT")
    const bad = await addWatermark(
      [await input(1)],
      addWatermarkOptions.parse({ text: "草稿" }),
      LIMITS,
    )
    expect(bad).toMatchObject({ ok: false, error: expect.stringMatching(/can’t be used/) })
  })
})

describe("images to PDF", () => {
  // A 1×1 PNG and a tiny JPEG with an EXIF orientation of 6.
  const png = Uint8Array.from(
    atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwHwYYGBgAQ/8D/YxCxOkAAAAASUVORK5CYII=",
    ),
    (c) => c.charCodeAt(0),
  )

  it("puts each image on its own page, landscape for wide images", async () => {
    const [out] = files(
      await imagesToPdf([{ name: "wide.png", bytes: png }], imagesToPdfOptions.parse({}), {
        ...LIMITS,
        maxPixels: 50_000_000,
      }),
    )
    expect(out.name).toBe("wide.pdf")
    const doc = await PDFDocument.load(out.bytes)
    const { width, height } = doc.getPage(0).getSize()
    expect(width).toBeGreaterThan(height)
  })

  it("refuses non-images and images over the pixel cap", async () => {
    const text = new TextEncoder().encode("not an image")
    expect(
      await imagesToPdf([{ name: "x.png", bytes: text }], imagesToPdfOptions.parse({}), LIMITS),
    ).toMatchObject({
      ok: false,
    })
    expect(
      await imagesToPdf([{ name: "big.png", bytes: png }], imagesToPdfOptions.parse({}), {
        ...LIMITS,
        maxPixels: 1,
      }),
    ).toMatchObject({ ok: false, error: expect.stringMatching(/megapixel/) })
  })

  it("reads EXIF orientation", () => {
    const exif = [
      0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0,
      0, 1, 0, 6, 0, 0, 0, 0, 0, 0,
    ]
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2, ...exif, 0xff, 0xda])
    expect(jpegOrientation(jpeg)).toBe(6)
    expect(orientationTurn(6)).toBe(90)
    expect(jpegOrientation(Uint8Array.from([0xff, 0xd8, 0xff, 0xda]))).toBe(1)
  })
})

describe("runPdfTool", () => {
  it("validates options and never throws", async () => {
    expect(await runPdfTool("rotate-pdf", [await input(1)], { angle: "45" }, LIMITS)).toMatchObject(
      { ok: false },
    )
    expect(await runPdfTool("nope", [], {}, LIMITS)).toMatchObject({ ok: false })
  })
})
