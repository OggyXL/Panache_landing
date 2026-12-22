import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Number the pages of a PDF in the corner or centre you choose, as 1, Page 1, or 1 of 10. Numbers sit where readers see them, even on pages that are turned.",
  steps: [
    "Drop a PDF onto the page, or choose it with the button.",
    "Choose the position, the style and the first number.",
    "Tick “Don’t number the first page” if your PDF has a cover.",
    "Press Add page numbers and download the result.",
  ],
  caveats: [
    "Numbers are added on top of the page. If something is already printed in that corner, choose another position.",
    "Numbers use a standard font (Helvetica) in dark grey.",
    "Password-protected PDFs can’t be changed. Save an unprotected copy first.",
  ],
  faq: [
    {
      question: "Can I start from a number other than 1?",
      answer: "Yes. Set “First number”, for example to continue numbering from another document.",
    },
    {
      question: "Is my PDF uploaded?",
      answer: "No. Numbers are added in your browser.",
    },
    {
      question: "What happens on landscape or turned pages?",
      answer:
        "The numbers follow how the page is shown, so they appear upright in the place you chose.",
    },
  ],
}

export default content
