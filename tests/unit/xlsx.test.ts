import { strFromU8, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { csvToXlsx } from "@/tools/csv-to-xlsx/process"
import { csvToXlsxOptions } from "@/tools/csv-to-xlsx/schema"
import { buildXlsx, columnName, escapeXml, isPlainNumber, sheetName } from "@/tools/data/xlsx"

const sheetXml = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)["xl/worksheets/sheet1.xml"])
const options = csvToXlsxOptions.parse({})

describe("XLSX writer", () => {
  it("names columns like a spreadsheet", () => {
    expect([0, 25, 26, 51, 701, 702, 16383].map(columnName)).toEqual([
      "A",
      "Z",
      "AA",
      "AZ",
      "ZZ",
      "AAA",
      "XFD",
    ])
  })

  it("treats only plain decimals as numbers", () => {
    for (const yes of ["0", "1204", "-3.5", "0.25", "123456789012345"])
      expect(isPlainNumber(yes), yes).toBe(true)
    for (const no of [
      "007",
      "1,204",
      "1e5",
      "1234567890123456",
      "12.",
      ".5",
      "+1",
      "",
      "1 000",
      "0x1F",
      "Infinity",
    ])
      expect(isPlainNumber(no), no).toBe(false)
  })

  it("escapes XML and drops characters XML can't hold", () => {
    expect(escapeXml(`a<b>&"c"\u0001\uD800`)).toBe("a&lt;b&gt;&amp;&quot;c&quot;")
  })

  it("cleans sheet names", () => {
    expect(sheetName("Q1/Q2: [draft]?")).toBe("Q1 Q2   draft")
    expect(sheetName("")).toBe("Sheet1")
    expect(sheetName("x".repeat(40))).toHaveLength(31)
  })

  it("writes a valid package with the parts Excel needs", () => {
    const files = unzipSync(buildXlsx([["a"]], { numbers: true, header: false }))
    expect(Object.keys(files).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
    ])
  })
})

describe("CSV to Excel", () => {
  it("keeps codes, formulas and long numbers as text, and plain numbers as numbers", () => {
    const result = csvToXlsx(
      "Code,Units,Formula,Card\n007,1204,=SUM(A1:A9),4111111111111111\n",
      options,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const xml = sheetXml(result.bytes)
    expect(xml).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">007</t></is></c>')
    expect(xml).toContain('<c r="B2"><v>1204</v></c>')
    expect(xml).toContain('<t xml:space="preserve">=SUM(A1:A9)</t>')
    expect(xml).not.toContain("<f>")
    expect(xml).toContain('<t xml:space="preserve">4111111111111111</t>')
    // Header row: bold and frozen.
    expect(xml).toContain('<c r="A1" s="1" t="inlineStr">')
    expect(xml).toContain('state="frozen"')
    expect(result.note).toBe("2 rows converted.")
  })

  it("can keep every cell as text, and handles semicolons and quotes", () => {
    const result = csvToXlsx('a;b\n"x;y";2\n', {
      ...options,
      delimiter: ";",
      numbers: false,
      header: false,
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const xml = sheetXml(result.bytes)
    expect(xml).toContain(">x;y</t>")
    expect(xml).toContain('<c r="B2" t="inlineStr"><is><t xml:space="preserve">2</t>')
    expect(xml).not.toContain("frozen")
  })

  it("explains empty and broken input", () => {
    expect(csvToXlsx("  \n", options)).toMatchObject({
      ok: false,
      error: { message: "The file is empty." },
    })
    const broken = csvToXlsx('a,b\n"open,1\n', options)
    expect(broken.ok).toBe(false)
  })
})
