import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Stamp text such as DRAFT or CONFIDENTIAL across every page of a PDF, diagonally or straight, in the colour and strength you choose.",
  steps: [
    "Drop a PDF onto the page, or choose it with the button.",
    "Type the watermark text and choose its direction, colour and opacity.",
    "Press Add watermark and download the result.",
  ],
  caveats: [
    "A watermark is not redaction: everything underneath stays in the file and can still be read and copied. To hide information, remove it from the source document instead.",
    "Anyone with a PDF editor can remove a watermark.",
    "The text can use letters from Western European languages. Other scripts aren’t supported yet.",
    "Long text is made smaller so it fits on the page.",
  ],
  faq: [
    {
      question: "Does a watermark protect my document?",
      answer:
        "It discourages copying and marks the status of a document, but it doesn’t secure it. The original content is still in the file.",
    },
    {
      question: "Is my PDF uploaded?",
      answer: "No. The watermark is added in your browser.",
    },
    {
      question: "Can I use an image as a watermark?",
      answer: "Not yet. This tool adds text only.",
    },
  ],
}

export default content
