import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Take the pages you need out of a PDF, split it into several files by page range, or cut it every few pages. Pages are copied exactly, with no loss of quality.",
  steps: [
    "Drop a PDF onto the page, or choose it with the button.",
    "Choose to extract pages into one file, make one file per range, or split every few pages.",
    "Enter the pages, for example 1-3, 5, 8- (8- means page 8 to the end).",
    "Press Split PDF and download the files, one by one or as a ZIP.",
  ],
  caveats: [
    "Password-protected PDFs can’t be split. Save an unprotected copy first.",
    "Links between pages that end up in different files stop working.",
    "PDFs can have up to 500 pages.",
  ],
  faq: [
    {
      question: "Can I put pages in a different order?",
      answer: "Yes. Pages are extracted in the order you type them, so 5, 1-2 puts page 5 first.",
    },
    {
      question: "Is my PDF uploaded?",
      answer: "No. Splitting happens in your browser.",
    },
    {
      question: "How do I split every page into its own file?",
      answer: "Choose “Split every few pages” and set Pages per file to 1.",
    },
  ],
}

export default content
