import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "See every page of a PDF as a thumbnail, then reorder, turn or remove pages and save a tidy new copy. Every action has a button, so it works with a keyboard as well as a mouse.",
  steps: [
    "Drop a PDF onto the page, or choose it with the button.",
    "Drag pages into order, or use each page’s Move earlier and Move later buttons.",
    "Use Rotate to turn a page, and Remove to leave it out (Restore brings it back).",
    "Press Save PDF and download the result.",
  ],
  caveats: [
    "Password-protected PDFs can’t be organized. Save an unprotected copy first.",
    "Thumbnails appear one by one; on long documents they take a moment.",
    "Bookmarks that point to removed pages stop working.",
  ],
  faq: [
    {
      question: "Is my PDF uploaded?",
      answer: "No. Thumbnails and the new PDF are both made in your browser.",
    },
    {
      question: "Does turning a page lower its quality?",
      answer: "No. The page is only marked as turned; its content isn’t redrawn.",
    },
    {
      question: "Can I undo removing a page?",
      answer: "Yes. Removed pages stay in the grid, greyed out, with a Restore button.",
    },
  ],
}

export default content
