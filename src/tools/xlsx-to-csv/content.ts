import { SPREADSHEET_CSV_CAVEATS, officeContent } from "../office/content"

export default officeContent({
  intro:
    "Export the data in an Excel workbook (.xlsx) as plain CSV files, ready for databases, scripts or any other app. Each sheet becomes its own UTF-8 CSV file.",
  from: "Excel (.xlsx)",
  to: "CSV",
  caveats: SPREADSHEET_CSV_CAVEATS,
  faq: [
    {
      question: "Comma or semicolon?",
      answer:
        "Comma is the standard. Choose semicolon if the CSV will be opened in Excel set to a language that uses a comma for decimals, such as French or German.",
    },
  ],
})
