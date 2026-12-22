import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Fix sideways or upside-down pages. Turn every page of a PDF, or only the ones you list, by 90 or 180 degrees.",
  steps: [
    "Drop a PDF onto the page, or choose it with the button.",
    "Choose how far to turn: 90° clockwise, 180°, or 90° anticlockwise.",
    "Turn all pages, or choose pages such as 2, 4-6.",
    "Press Rotate PDF and download the result.",
  ],
  caveats: [
    "Turning adds to any rotation a page already has.",
    "Password-protected PDFs can’t be changed. Save an unprotected copy first.",
  ],
  faq: [
    {
      question: "Does rotating lower the quality?",
      answer: "No. Pages are marked as turned; nothing is redrawn or compressed.",
    },
    {
      question: "Is my PDF uploaded?",
      answer: "No. It’s changed in your browser and stays on your device.",
    },
    {
      question: "Will it stay rotated in other apps?",
      answer: "Yes. The rotation is saved in the PDF, so every reader shows it the same way.",
    },
  ],
}

export default content
