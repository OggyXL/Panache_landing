import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Turn JSON into YAML that’s easy to read and edit, for configuration files, CI pipelines or Kubernetes manifests. Text that YAML could misread, such as “yes” or “0777”, is quoted so it stays text.",
  steps: [
    "Paste JSON into the input box, or drop a .json file onto the page.",
    "Choose 2 or 4 spaces of indentation, and whether to sort keys.",
    "Press Convert to YAML.",
    "Copy the YAML, or download it as a .yaml file.",
  ],
  caveats: [
    "JSON has no comments, so the YAML won’t have any either.",
    "Strings that older YAML readers treat as true/false or numbers (yes, no, on, off, 0777) are quoted, so every reader sees the same value.",
    "Repeated objects are written out in full; no anchors or aliases are created.",
  ],
  faq: [
    {
      question: "Is the result valid YAML 1.2?",
      answer:
        "Yes. It also quotes values the older YAML 1.1 rules would misread, so it works with tools like PyYAML too.",
    },
    {
      question: "Will key order stay the same?",
      answer: "Yes, keys keep their original order unless you turn on “Sort keys alphabetically”.",
    },
    {
      question: "Does my file leave my computer?",
      answer: "No. The conversion runs entirely in your browser.",
    },
  ],
}

export default content
