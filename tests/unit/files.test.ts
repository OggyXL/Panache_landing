import { describe, expect, it } from "vitest"
import { detectFormat, formatFromName, sniffFormat } from "@/lib/files/detect"
import { replaceExtension, safeFilename } from "@/lib/files/filename"
import { formatBytes } from "@/lib/files/format-bytes"
import { checkSelection, formatError } from "@/lib/files/validate"

const bytes = (...values: number[]) => new Uint8Array(values)
const text = (value: string) => new TextEncoder().encode(value)

describe("sniffFormat", () => {
  it("recognises binary signatures", () => {
    expect(sniffFormat(text("%PDF-1.7\n"))).toBe("pdf")
    expect(sniffFormat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("png")
    expect(sniffFormat(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg")
    expect(sniffFormat(text("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp")
    expect(sniffFormat(bytes(0x50, 0x4b, 0x03, 0x04))).toBe("zip")
    const tar = new Uint8Array(512)
    tar.set(text("ustar"), 257)
    expect(sniffFormat(tar)).toBe("tar")
  })

  it("returns null for text and unknown or truncated data", () => {
    expect(sniffFormat(text('{"a":1}'))).toBeNull()
    expect(sniffFormat(bytes())).toBeNull()
    expect(sniffFormat(text("RIFF\0\0\0\0WAVE"))).toBeNull()
  })
})

describe("detectFormat", () => {
  it("trusts content over the file name", () => {
    expect(detectFormat(text("%PDF-1.4"), "photo.png")).toBe("pdf")
  })

  it("uses the extension for text formats only when the content is text", () => {
    expect(detectFormat(text('{"a":1}'), "data.json")).toBe("json")
    expect(detectFormat(text("a,b\n1,2"), "DATA.CSV")).toBe("csv")
    expect(detectFormat(bytes(0x00, 0x01, 0x02), "data.json")).toBeNull()
  })

  it("names ZIP-based office files by extension", () => {
    const zip = bytes(0x50, 0x4b, 0x03, 0x04)
    expect(detectFormat(zip, "report.docx")).toBe("docx")
    expect(detectFormat(zip, "sheet.xlsx")).toBe("xlsx")
    expect(detectFormat(zip, "archive.zip")).toBe("zip")
    expect(detectFormat(zip, "fake.pdf")).toBe("zip")
  })

  it("reads extensions case-insensitively", () => {
    expect(formatFromName("Scan.JPEG")).toBe("jpeg")
    expect(formatFromName("notes")).toBeNull()
  })
})

describe("checkSelection", () => {
  const limits = { maxBytes: 1000, maxFiles: 2 }

  it("rejects empty and oversized files with a clear message", () => {
    const result = checkSelection(
      [
        { name: "ok.pdf", size: 10 },
        { name: "empty.pdf", size: 0 },
        { name: "big.pdf", size: 5000 },
      ],
      0,
      limits,
    )
    expect(result.accepted.map((f) => f.name)).toEqual(["ok.pdf"])
    expect(result.errors).toEqual([
      "empty.pdf is empty.",
      "big.pdf is 4.9 KB. This tool accepts files up to 1000 bytes.",
    ])
  })

  it("caps the number of files, counting ones already queued", () => {
    const files = [1, 2, 3].map((n) => ({ name: `${n}.pdf`, size: 10 }))
    const result = checkSelection(files, 1, limits)
    expect(result.accepted).toHaveLength(1)
    expect(result.errors[0]).toMatch(/up to 2 files at once, so 2 files were not added/)
    expect(checkSelection(files, 0, { maxBytes: 1000, maxFiles: 1 }).errors[0]).toMatch(
      /one file at a time/,
    )
  })
})

describe("formatError", () => {
  it("accepts matching formats and explains mismatches", () => {
    expect(formatError("a.pdf", "pdf", ["pdf"])).toBeNull()
    expect(formatError("a.png", "png", ["pdf"])).toBe(
      "a.png is in PNG format. This tool accepts PDF.",
    )
    expect(formatError("a.bin", null, ["jpeg", "png"])).toBe(
      "a.bin doesn't look like a supported file. This tool accepts JPEG, PNG.",
    )
  })
})

describe("safeFilename", () => {
  it("strips folders, control and reserved characters", () => {
    expect(safeFilename("../../etc/passwd")).toBe("passwd")
    expect(safeFilename("C:\\Users\\me\\a<b>.pdf")).toBe("a_b_.pdf")
    expect(safeFilename("bad\u0000name.txt")).toBe("bad_name.txt")
    expect(safeFilename("...hidden")).toBe("hidden")
    expect(safeFilename("   ")).toBe("file")
  })

  it("shortens long names but keeps the extension", () => {
    const name = safeFilename(`${"a".repeat(300)}.pdf`)
    expect(name.length).toBe(120)
    expect(name.endsWith(".pdf")).toBe(true)
  })

  it("replaces extensions", () => {
    expect(replaceExtension("report.final.json", ".yaml")).toBe("report.final.yaml")
    expect(replaceExtension("notes", ".yaml")).toBe("notes.yaml")
  })
})

describe("formatBytes", () => {
  it("formats sizes in 1024 steps", () => {
    expect(formatBytes(1)).toBe("1 byte")
    expect(formatBytes(512)).toBe("512 bytes")
    expect(formatBytes(1536)).toBe("1.5 KB")
    expect(formatBytes(10 * 1024 * 1024)).toBe("10 MB")
    expect(formatBytes(100 * 1024 * 1024)).toBe("100 MB")
    expect(formatBytes(-5)).toBe("0 bytes")
  })
})
