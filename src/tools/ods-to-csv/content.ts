import { SPREADSHEET_CSV_CAVEATS, officeContent } from "../office/content"

export default officeContent({
  intro:
    "Export the data in an OpenDocument spreadsheet (.ods) as plain CSV files. Each sheet becomes its own UTF-8 CSV file.",
  from: "OpenDocument spreadsheet (.ods)",
  to: "CSV",
  caveats: SPREADSHEET_CSV_CAVEATS,
  faq: [
    {
      question: "Can I go the other way?",
      answer: "Yes: the CSV to Excel tool turns a CSV file into a workbook, right in your browser.",
    },
  ],
})
