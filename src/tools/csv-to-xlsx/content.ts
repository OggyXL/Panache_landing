import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Turn a CSV file into an Excel workbook (.xlsx) right in your browser. Text stays exactly as written, so codes like 007 keep their leading zeros, and nothing in the file is ever run as a formula.",
  steps: [
    "Drop a .csv file onto the page, or press “Choose files”.",
    "Leave the separator on “Detect automatically”, or pick one.",
    "Choose whether plain numbers become numbers and whether the first row is a header.",
    "Press Convert to Excel and download the workbook.",
  ],
  caveats: [
    "Only plain numbers (like 1204 or -3.5) become numbers. Dates, currencies, percentages and numbers with thousands separators stay as text, exactly as written.",
    "Numbers with more than 15 digits, such as card or account numbers, stay as text so no digits are lost.",
    "Cells starting with = + - or @ are stored as text and never run as formulas.",
    "Everything goes on one sheet. Excel holds at most 1,048,576 rows and 16,384 columns.",
    "Files that aren't UTF-8 are read as Windows-1252.",
  ],
  faq: [
    {
      question: "Is my data uploaded?",
      answer: "No. The workbook is built in your browser, so your file stays on your device.",
    },
    {
      question: "Why are my dates text?",
      answer:
        "Date formats differ between countries, so guessing could swap days and months. Keeping them as text means nothing changes; Excel's “Text to Columns” can turn them into dates in the format you choose.",
    },
  ],
}

export default content
