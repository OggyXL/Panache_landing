import { SPREADSHEET_PDF_CAVEATS, officeContent } from "../office/content"

export default officeContent({
  intro:
    "Turn Excel workbooks (.xlsx) into PDFs for sharing and printing. Every sheet is included, laid out with the print settings saved in your file.",
  from: "Excel (.xlsx)",
  to: "PDF",
  caveats: [
    ...SPREADSHEET_PDF_CAVEATS,
    "Old .xls files and macro-enabled .xlsm files aren't supported.",
  ],
  faq: [
    {
      question: "Why is my sheet split across several pages?",
      answer:
        "The sheet is wider than a page and the file has no print settings. In Excel, set Page Layout → Fit to 1 page wide, save, and convert again.",
    },
  ],
})
