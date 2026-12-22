import { SPREADSHEET_PDF_CAVEATS, officeContent } from "../office/content"

export default officeContent({
  intro:
    "Turn OpenDocument spreadsheets (.ods), as saved by LibreOffice Calc, into PDFs for sharing and printing. Every sheet is included, using its print settings.",
  from: "OpenDocument spreadsheet (.ods)",
  to: "PDF",
  caveats: SPREADSHEET_PDF_CAVEATS,
  faq: [
    {
      question: "Can I choose which sheets to include?",
      answer:
        "Not yet: every sheet is converted. Delete or hide sheets you don't need before converting.",
    },
  ],
})
