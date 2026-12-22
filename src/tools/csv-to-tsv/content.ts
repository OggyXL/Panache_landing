import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Change a comma- or semicolon-separated CSV file into tab-separated TSV, ready to paste into a spreadsheet or load into a database. Quoted fields are read correctly, and cells are copied exactly as text.",
  steps: [
    "Paste CSV into the input box, or drop a .csv file onto the page.",
    "Leave the separator on “Detect automatically”, or pick comma or semicolon.",
    "Press Convert to TSV.",
    "Copy the result, or download it as a .tsv file.",
  ],
  caveats: [
    "Cells are copied as text: numbers, dates and leading zeros stay exactly as written.",
    "Formulas are never calculated. Turn on “Protect against spreadsheet formulas” if the file came from someone you don’t trust.",
    "A cell that contains a tab or a line break is wrapped in quotes so it stays one cell.",
    "Files that aren’t UTF-8 are read as Windows-1252, and you’re told when that happens.",
  ],
  faq: [
    {
      question: "My CSV uses semicolons. Will that work?",
      answer:
        "Yes. Automatic detection recognises commas and semicolons, or you can choose the separator yourself.",
    },
    {
      question: "What does “Protect against spreadsheet formulas” do?",
      answer:
        "It adds an apostrophe before any cell starting with =, +, - or @, so Excel and similar apps show it as text instead of running it as a formula.",
    },
    {
      question: "Is my data uploaded?",
      answer: "No. The conversion runs in your browser, so your file stays on your device.",
    },
  ],
}

export default content
