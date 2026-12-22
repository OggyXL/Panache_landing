import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Combine up to 20 PDFs into one file, in the order you choose. Your files are joined in your browser and never uploaded.",
  steps: [
    "Drop your PDFs onto the page, or choose them with the button.",
    "Put them in order: drag them, or use the up and down buttons.",
    "Press Merge PDFs and download merged.pdf.",
  ],
  caveats: [
    "Password-protected PDFs can’t be merged. Save an unprotected copy first.",
    "Bookmarks and the table of contents of the original files aren’t carried over.",
    "Form fields with the same name in different files may share their values after merging.",
    "The merged file can have up to 500 pages.",
  ],
  faq: [
    {
      question: "Are my PDFs uploaded?",
      answer: "No. Merging happens in your browser, in a background worker.",
    },
    {
      question: "Will the quality change?",
      answer: "No. Pages are copied as they are, without re-compressing text or images.",
    },
    {
      question: "How do I change the order?",
      answer: "Drag a file in the list, or use its Move up and Move down buttons.",
    },
  ],
}

export default content
