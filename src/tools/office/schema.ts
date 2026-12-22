import { z } from "zod"

/** Document, spreadsheet and presentation to PDF: no options; LibreOffice's PDF export defaults. */
export const officeToPdfOptions = z.object({})

/** Spreadsheet to CSV: which sheets, and the separator. Always UTF-8, values as shown. */
export const spreadsheetToCsvOptions = z.object({
  sheets: z.enum(["all", "first"]).default("all"),
  delimiter: z.enum(["comma", "semicolon", "tab"]).default("comma"),
})

export type OfficeToPdfOptions = z.infer<typeof officeToPdfOptions>
export type SpreadsheetToCsvOptions = z.infer<typeof spreadsheetToCsvOptions>
