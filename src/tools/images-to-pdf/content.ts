import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Turn JPG and PNG images into one PDF, one image per page, in the order you choose. Photos taken sideways on a phone come out upright.",
  steps: [
    "Drop your images onto the page, or choose them with the button.",
    "Put them in order: drag them, or use the up and down buttons.",
    "Choose the page size, orientation and margin.",
    "Press Create PDF and download it.",
  ],
  caveats: [
    "Images are scaled to fit the page without stretching, so very wide or tall images get white space around them.",
    "Images are placed as they are, so the PDF is about as large as the images together.",
    "Mirrored phone photos (rare) are turned upright but not flipped.",
    "Up to 50 images, each up to 25 MB and 50 megapixels.",
  ],
  faq: [
    {
      question: "Are my images uploaded?",
      answer: "No. The PDF is built in your browser.",
    },
    {
      question: "Can I use WebP or HEIC images?",
      answer: "Not directly. Convert WebP images to JPEG or PNG first with the image converter.",
    },
    {
      question: "What does “Same as each image” page size do?",
      answer: "Each page takes the size of its image, so nothing is scaled down.",
    },
  ],
}

export default content
