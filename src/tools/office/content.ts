import type { ToolContent } from "../types"

/** Shared copy for office conversions (Phase 6): all run on our servers with LibreOffice. */
const PRIVACY_FAQ = {
  question: "Is my file uploaded?",
  answer:
    "Yes: browsers can't read these formats accurately, so the conversion runs on our servers. The page asks before uploading anything. Your file and the result are deleted automatically within 24 hours, or straight away when you press “Delete from our servers now”. Nobody looks at them.",
}
const MACROS_FAQ = {
  question: "Are macros or links in my file run?",
  answer:
    "No. Macros are never run, and links to other files or websites are never followed: the converter uses only what's inside your file.",
}
const FONTS_CAVEAT =
  "Fonts that aren't embedded in the file are replaced with a close match of the same width (for example Carlito for Calibri), so line breaks can move slightly."

type OfficeContentInput = {
  intro: string
  from: string
  to: string
  caveats: string[]
  faq?: ToolContent["faq"]
}

export function officeContent({
  intro,
  from,
  to,
  caveats,
  faq = [],
}: OfficeContentInput): ToolContent {
  return {
    intro,
    steps: [
      `Drop your ${from} files onto the page, or press “Choose files” (up to 5 at a time).`,
      "Tick the box to agree to uploading them to our servers.",
      `Press Convert to ${to}, then download each result.`,
      "Delete your files from our servers straight away, or leave them to be deleted within 24 hours.",
    ],
    caveats: [
      ...caveats,
      "Password-protected files can't be converted: remove the password first.",
    ],
    faq: [...faq, PRIVACY_FAQ, MACROS_FAQ],
  }
}

export const DOCUMENT_CAVEATS = [
  FONTS_CAVEAT,
  "Most layouts carry over: headings, lists, tables, images, headers and footers, footnotes and page sizes.",
  "Complex Word features can look different: text boxes anchored in unusual ways, SmartArt, some charts, and equations may shift or render simply.",
  "Tracked changes and comments are shown as the document would print. Accept or reject changes first if you want a clean copy.",
  "Fields such as dates and page numbers show the values saved in the file; nothing is recalculated.",
]

export const PRESENTATION_CAVEATS = [
  FONTS_CAVEAT,
  "Each slide becomes one page. Animations, transitions and embedded audio or video can't move into a PDF; you get each slide as it looks when fully built.",
  "Speaker notes aren't included.",
  "Some effects (3D, unusual gradients, SmartArt) may look simpler than in PowerPoint.",
]

export const SPREADSHEET_PDF_CAVEATS = [
  FONTS_CAVEAT,
  "Every sheet is included, using its print settings: print areas, page orientation and page breaks set in the file are respected.",
  "Wide sheets without print settings are split across pages. Set the print area or “fit to page” in your spreadsheet app first for a tidier result.",
  "Formulas aren't recalculated: the PDF shows the values saved in the file.",
  "Charts are drawn by the converter and may differ slightly from Excel's.",
]

export const SPREADSHEET_CSV_CAVEATS = [
  "Each sheet becomes its own CSV file, named after the sheet (or choose the first sheet only).",
  "Values are written as they appear in the cells, so dates, currencies and rounding follow the cell formats.",
  "Formulas aren't recalculated or exported: you get the values saved in the file.",
  "CSV has no formatting, so colours, merged cells, charts and images are left out.",
  "Text starting with =, +, - or @ is written as it is. If you'll open the CSV in a spreadsheet app and the file came from someone you don't trust, check those cells.",
  "Files are UTF-8. Older Excel versions may need “Data → From Text/CSV” to read accented letters correctly.",
]
