import { PRESENTATION_CAVEATS, officeContent } from "../office/content"

export default officeContent({
  intro:
    "Turn OpenDocument presentations (.odp), as saved by LibreOffice Impress, into PDFs with one slide per page.",
  from: "OpenDocument presentation (.odp)",
  to: "PDF",
  caveats: PRESENTATION_CAVEATS,
  faq: [
    {
      question: "Can I convert PowerPoint files too?",
      answer: "Yes, with the PowerPoint to PDF tool.",
    },
  ],
})
