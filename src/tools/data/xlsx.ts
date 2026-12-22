import { strToU8, zipSync } from "fflate"

/**
 * A minimal, standards-compliant XLSX writer (one worksheet). Text is written as inline
 * strings, which spreadsheet apps never evaluate: a cell such as "=1+1" stays text, and
 * "007" keeps its leading zeros. Only plain decimal numbers become numbers.
 */

/** Excel's own limits. */
export const XLSX_LIMITS = { rows: 1_048_576, columns: 16_384, cellChars: 32_767 }

export type XlsxOptions = {
  /** Plain decimal numbers become numbers; otherwise every cell is text. */
  numbers: boolean
  /** Bold the first row and keep it visible while scrolling. */
  header: boolean
  sheetName?: string
}

// Up to 15 significant digits (what a spreadsheet keeps exactly), no leading zeros,
// no thousands separators, no exponents.
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/
export function isPlainNumber(value: string): boolean {
  if (!NUMBER.test(value)) return false
  const digits = value.replace(/^-/, "").replace(".", "").replace(/^0+/, "")
  return digits.length <= 15
}

/** Column letters: 0 → A, 25 → Z, 26 → AA. */
export function columnName(index: number): string {
  let name = ""
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}

// Characters XML 1.0 can't hold (control characters, lone surrogates) are dropped.
const INVALID_XML =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g
export const escapeXml = (text: string) =>
  text
    .replace(INVALID_XML, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

/** Sheet names: at most 31 characters, none of : \ / ? * [ ] */
export function sheetName(name: string | undefined): string {
  const cleaned = (name ?? "")
    .replace(/[:\\/?*[\]]/g, " ")
    .trim()
    .slice(0, 31)
  return cleaned || "Sheet1"
}

export function buildXlsx(rows: string[][], options: XlsxOptions): Uint8Array {
  if (rows.length > XLSX_LIMITS.rows)
    throw new RangeError(
      `This has ${rows.length.toLocaleString("en")} rows; Excel holds at most 1,048,576.`,
    )
  const widest = rows.reduce((max, row) => Math.max(max, row.length), 0)
  if (widest > XLSX_LIMITS.columns)
    throw new RangeError(
      `This has ${widest.toLocaleString("en")} columns; Excel holds at most 16,384.`,
    )

  const sheetRows: string[] = []
  rows.forEach((row, r) => {
    const cells: string[] = []
    row.forEach((value, c) => {
      if (value === "") return
      if (value.length > XLSX_LIMITS.cellChars)
        throw new RangeError(`Row ${r + 1} has a cell longer than Excel's 32,767 characters.`)
      const ref = `${columnName(c)}${r + 1}`
      const style = options.header && r === 0 ? ' s="1"' : ""
      if (options.numbers && !(options.header && r === 0) && isPlainNumber(value)) {
        cells.push(`<c r="${ref}"${style}><v>${value}</v></c>`)
      } else {
        cells.push(
          `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`,
        )
      }
    })
    sheetRows.push(`<row r="${r + 1}">${cells.join("")}</row>`)
  })

  const frozen = options.header
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : ""
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `${xml}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName(options.sheetName))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    "xl/styles.xml": strToU8(
      `${xml}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `${xml}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${frozen}<sheetData>${sheetRows.join("")}</sheetData></worksheet>`,
    ),
  }
  return zipSync(files, { level: 6 })
}
