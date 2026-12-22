import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Crop an image to just the part you want, turn it by 90 or 180 degrees, or flip it. Drag the crop box, use the arrow keys, or type exact pixel values.",
  steps: [
    "Drop an image onto the page, or choose it with the button.",
    "Drag the crop box to move it and its corner to resize it. With the keyboard, use the arrow keys to move and Shift + arrow keys to resize.",
    "Or type exact values in the crop fields, then choose a rotation or flip.",
    "Press Save image and download the result.",
  ],
  caveats: [
    "Crop values are in pixels of the image as it appears, after turning photos the right way up.",
    "The crop is applied first, then the rotation and flips.",
    "Metadata such as EXIF and GPS location is removed from the saved image.",
  ],
  faq: [
    {
      question: "How do I reset the crop?",
      answer: "Set the crop width or height to empty, and the whole image is used.",
    },
    {
      question: "Is my image uploaded?",
      answer: "No. Editing happens in your browser, so the image stays on your device.",
    },
    {
      question: "Can I edit several images at once?",
      answer:
        "This tool works on one image at a time, because each needs its own crop. To resize or convert many images, use those tools instead.",
    },
  ],
}

export default content
