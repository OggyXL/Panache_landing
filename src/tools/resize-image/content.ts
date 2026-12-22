import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Resize JPEG, PNG and WebP images to an exact width and height, or by a percentage. Keep the proportions so nothing looks stretched, and resize up to 20 images in one go.",
  steps: [
    "Drop your images onto the page, or choose them with the button.",
    "Choose “Width and height” and enter one or both sizes, or choose “Percentage”.",
    "Leave “Keep proportions” on to avoid stretching. With both sizes set, the image fits inside them.",
    "Press Resize images, then download each image or all of them as a ZIP.",
  ],
  caveats: [
    "Making an image larger can’t add detail; it will look softer.",
    "The result can be at most 50 megapixels.",
    "Metadata such as EXIF and GPS location is removed, and photos are turned the right way up.",
    "File names get the new size added, for example photo-1200x800.jpg.",
  ],
  faq: [
    {
      question: "How do I resize to an exact size without stretching?",
      answer:
        "Turn on “Keep proportions” and enter both sizes: the image is fitted inside them. To fill an exact shape, crop it first with the crop tool.",
    },
    {
      question: "Are my images uploaded?",
      answer: "No. Resizing happens in your browser, so your images stay on your device.",
    },
    {
      question: "Can I change the format at the same time?",
      answer: "Yes. Use “Save as” to pick JPEG, PNG or WebP.",
    },
  ],
}

export default content
