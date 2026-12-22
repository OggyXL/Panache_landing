import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Convert YAML to JSON with safe parsing. Plain data comes through as you’d expect; custom tags are rejected instead of guessed at, and alias-heavy files that could overload a converter are stopped.",
  steps: [
    "Paste YAML into the input box, or drop a .yaml or .yml file onto the page.",
    "Choose pretty-printed or minified JSON.",
    "Press Convert to JSON.",
    "Copy the JSON, or download it as a .json file.",
  ],
  caveats: [
    "Only one YAML document is converted at a time. Files with several documents separated by --- are rejected with a message.",
    "Custom tags such as !!python/object or !Ref aren’t supported and stop the conversion.",
    "Dates and times stay as text, because JSON has no date type.",
    "Aliases (*name) are expanded, up to a safe limit. Comments are dropped, since JSON can’t hold them.",
    "Keys must be unique; a repeated key is reported as an error.",
  ],
  faq: [
    {
      question: "Why was my file with !Ref or !Sub rejected?",
      answer:
        "Those are custom tags from tools like AWS CloudFormation. Their meaning depends on that tool, so converting them to plain JSON would silently change your data. Resolve them in the tool that defines them first.",
    },
    {
      question: "What does “too many aliases” mean?",
      answer:
        "A small YAML file can reference the same data so many times that it expands to gigabytes (a “billion laughs” attack). The converter stops before that happens.",
    },
    {
      question: "Is anything uploaded?",
      answer: "No. Your YAML is parsed in your browser and never sent anywhere.",
    },
  ],
}

export default content
