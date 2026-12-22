import { DOCUMENT_CAVEATS, officeContent } from "../office/content"

export default officeContent({
  intro:
    "Turn OpenDocument text files (.odt), as saved by LibreOffice Writer and OpenOffice, into PDFs that anyone can open. The converter is LibreOffice itself, so layouts carry over faithfully.",
  from: "OpenDocument text (.odt)",
  to: "PDF",
  caveats: DOCUMENT_CAVEATS.slice(0, 1).concat(DOCUMENT_CAVEATS.slice(3)),
  faq: [
    {
      question: "Can I convert Word files too?",
      answer: "Yes, with the Word to PDF tool.",
    },
  ],
})
