import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Convert JPEG, PNG and WebP images into any of the three formats, up to 20 at a time. Everything happens in your browser, and the converted images carry no hidden location or camera data.",
  steps: [
    "Drop your images onto the page, or choose them with the button.",
    "Pick the format to convert to, and the quality for JPEG or WebP.",
    "For JPEG, choose the colour that fills transparent areas.",
    "Press Convert images, then download each image or all of them as a ZIP.",
  ],
  caveats: [
    "JPEG can’t store transparency: transparent areas are filled with the background colour you choose.",
    "Converting to JPEG or WebP is lossy. PNG keeps every pixel, but files are usually larger.",
    "Metadata such as EXIF, GPS location and camera details is removed. Photos are turned the right way up first.",
    "Animated WebP images are converted as a single still frame.",
    "Some browsers, including Safari, can’t save WebP. You’ll see a message if yours can’t.",
  ],
  faq: [
    {
      question: "Are my images uploaded?",
      answer: "No. They’re converted on your device, in a background worker in your browser.",
    },
    {
      question: "Which format should I pick?",
      answer:
        "JPEG for photos that must open everywhere, PNG for screenshots, logos and anything with transparency, and WebP for the smallest files on the web.",
    },
    {
      question: "How large can images be?",
      answer: "Up to 25 MB and 50 megapixels each, and up to 20 images at once.",
    },
  ],
}

export default content
