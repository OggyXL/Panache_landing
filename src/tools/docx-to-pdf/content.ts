import { DOCUMENT_CAVEATS, officeContent } from "../office/content"

export default officeContent({
  intro:
    "Turn Word documents (.docx) into PDFs that look the same on every device and print the way you expect. The conversion keeps your text, headings, tables, images, headers and footers, and embeds the fonts it uses.",
  from: "Word (.docx)",
  to: "PDF",
  caveats: [
    ...DOCUMENT_CAVEATS,
    "Old .doc files aren't supported: open them in Word or LibreOffice and save as .docx first.",
  ],
  faq: [
    {
      question: "Will my PDF look exactly like it does in Word?",
      answer:
        "Usually very close. Differences come from fonts that aren't in the file and from a few Word-only layout features; the notes above list them.",
    },
  ],
})
