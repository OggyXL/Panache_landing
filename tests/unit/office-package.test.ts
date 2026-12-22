import { readFile } from "node:fs/promises"
import { strToU8, zipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { checkOfficePackage } from "../../workers/office/src/package"

const fixture = (name: string) =>
  readFile(new URL(`../fixtures/office/${name}`, import.meta.url)).then((b) => new Uint8Array(b))

describe("office package checks (before LibreOffice sees a file)", () => {
  it("accepts the real fixtures", async () => {
    for (const [name, format] of [
      ["document.docx", "docx"],
      ["document.odt", "odt"],
      ["workbook.xlsx", "xlsx"],
      ["workbook.ods", "ods"],
      ["slides.pptx", "pptx"],
      ["slides.odp", "odp"],
    ] as const) {
      const bytes = await fixture(name)
      expect(() => checkOfficePackage(bytes, format), name).not.toThrow()
    }
  })

  it("refuses a file whose contents are another office type", async () => {
    const xlsx = await fixture("workbook.xlsx")
    const odt = await fixture("document.odt")
    expect(() => checkOfficePackage(xlsx, "docx")).toThrow(
      expect.objectContaining({ code: "INVALID_FILE" }),
    )
    expect(() => checkOfficePackage(odt, "ods")).toThrow(
      expect.objectContaining({ code: "INVALID_FILE" }),
    )
  })

  it("refuses non-ZIP and truncated files", async () => {
    expect(() => checkOfficePackage(strToU8("not a document at all"), "docx")).toThrow(
      expect.objectContaining({ code: "INVALID_FILE" }),
    )
    const docx = await fixture("document.docx")
    expect(() => checkOfficePackage(docx.subarray(0, docx.length - 40), "docx")).toThrow(
      expect.objectContaining({ code: "INVALID_FILE" }),
    )
  })

  it("refuses decompression bombs from the directory alone", () => {
    const bomb = zipSync(
      {
        "[Content_Types].xml": strToU8("<Types/>"),
        "word/document.xml": new Uint8Array(64 * 1024 ** 2),
      },
      { level: 9 },
    )
    expect(bomb.length).toBeLessThan(1024 ** 2)
    expect(() => checkOfficePackage(bomb, "docx")).toThrow(
      expect.objectContaining({ code: "LIMIT_EXCEEDED" }),
    )
  })

  it("refuses password-protected OpenDocument files", () => {
    const encrypted = zipSync({
      mimetype: [strToU8("application/vnd.oasis.opendocument.text"), { level: 0 }],
      "META-INF/manifest.xml": strToU8(
        '<manifest:manifest><manifest:file-entry manifest:full-path="content.xml"><manifest:encryption-data/></manifest:file-entry></manifest:manifest>',
      ),
      "content.xml": new Uint8Array(100),
    })
    expect(() => checkOfficePackage(encrypted, "odt")).toThrow(
      expect.objectContaining({ code: "ENCRYPTED_FILE" }),
    )
  })
})
