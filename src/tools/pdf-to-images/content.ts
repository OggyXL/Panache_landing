import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Save the pages of a PDF as PNG or JPEG images at the resolution you need, from screen quality to print. Download one page or all of them as a ZIP.",
  steps: [
    "Drop a PDF onto the page, or choose it with the button.",
    "Choose PNG for sharp text or JPEG for smaller files, and a resolution.",
    "Convert all pages, or choose pages such as 1-3, 5.",
    "Press Convert to images and download them.",
  ],
  caveats: [
    "Higher resolutions make much larger files and take longer: 300 dpi is about four times the pixels of 150 dpi.",
    "Very large pages at high resolution may be refused; choose a lower resolution if that happens.",
    "Password-protected PDFs can’t be converted.",
    "Text in the images can’t be selected or searched.",
  ],
  faq: [
    {
      question: "Which resolution should I choose?",
      answer: "150 dpi is sharp on screens and fine for most uses. Use 300 dpi for printing.",
    },
    {
      question: "Is my PDF uploaded?",
      answer: "No. Pages are drawn in your browser.",
    },
    {
      question: "Can I get one image with every page?",
      answer: "Not yet. Each page becomes its own image.",
    },
  ],
}

export default content
