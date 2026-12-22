import { PRESENTATION_CAVEATS, officeContent } from "../office/content"

export default officeContent({
  intro:
    "Turn PowerPoint presentations (.pptx) into PDFs with one slide per page: easy to share, print, or read on any device without PowerPoint.",
  from: "PowerPoint (.pptx)",
  to: "PDF",
  caveats: [...PRESENTATION_CAVEATS, "Old .ppt files aren't supported: save them as .pptx first."],
  faq: [
    {
      question: "Are hidden slides included?",
      answer: "No. Hidden slides are left out, as they are when you present.",
    },
  ],
})
