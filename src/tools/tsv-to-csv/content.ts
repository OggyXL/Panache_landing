import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Change tab-separated TSV into CSV that spreadsheets and import tools accept. Fields that contain commas, quotes or line breaks are quoted correctly, so every cell stays in its column.",
  steps: [
    "Paste TSV into the input box, or drop a .tsv file onto the page.",
    "Choose a comma or a semicolon as the separator, and whether to quote every field.",
    "Press Convert to CSV.",
    "Copy the result, or download it as a .csv file.",
  ],
  caveats: [
    "Cells are copied as text: numbers, dates and leading zeros stay exactly as written.",
    "Formulas are never calculated. Turn on “Protect against spreadsheet formulas” before opening untrusted data in a spreadsheet.",
    "Lines end with CRLF, the CSV standard, which every major spreadsheet app reads.",
  ],
  faq: [
    {
      question: "When should I use a semicolon?",
      answer:
        "Spreadsheet apps set to many European languages expect semicolon-separated CSV, because the comma is the decimal separator there.",
    },
    {
      question: "Why are some fields in quotes?",
      answer:
        "CSV needs quotes around any field that contains the separator, a quote or a line break. Turn on “Put quotes around every field” if the program you’re importing into expects quotes everywhere.",
    },
    {
      question: "Does my file leave my device?",
      answer: "No. Everything happens in your browser.",
    },
  ],
}

export default content
