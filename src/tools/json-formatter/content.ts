import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Paste JSON or open a .json file to check that it’s valid and lay it out neatly, or squeeze it onto one line. If something’s wrong, you’ll see the line and column of the first problem.",
  steps: [
    "Paste your JSON into the input box, or drop a .json file onto the page.",
    "Choose a layout: 2 spaces, 4 spaces, tabs, or minified on one line.",
    "Turn on “Sort keys alphabetically” if you want keys in a predictable order.",
    "Press Format JSON, then copy the result or download it as a .json file.",
  ],
  caveats: [
    "Formatting checks syntax only. It doesn’t check your data against a schema.",
    "Numbers are read as JavaScript numbers, so integers above 9,007,199,254,740,991 lose precision. Keep very large IDs as strings.",
    "Duplicate keys are allowed by JSON parsers; the last value wins and the others are dropped.",
    "Comments and trailing commas aren’t valid JSON and are reported as errors.",
  ],
  faq: [
    {
      question: "Is my JSON uploaded anywhere?",
      answer:
        "No. Formatting happens in your browser, in a background worker, so the text never leaves your device.",
    },
    {
      question: "Why does it say my JSON is invalid when my code accepts it?",
      answer:
        "Some tools accept a relaxed form of JSON with comments, single quotes or trailing commas. Standard JSON allows none of these. The error message points to the first one it finds.",
    },
    {
      question: "How large a file can I format?",
      answer: "Up to 10 MB of text, either pasted or opened from a file.",
    },
  ],
}

export default content
