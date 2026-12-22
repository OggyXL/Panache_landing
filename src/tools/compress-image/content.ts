import type { ToolContent } from "../types"

const content: ToolContent = {
  intro:
    "Make JPEG and WebP images smaller by lowering the quality a little, and optionally shrinking very large photos. You’ll see the size before and after, so you can keep whichever is better.",
  steps: [
    "Drop your JPEG or WebP images onto the page, or choose them with the button.",
    "Set the quality. Around 70–80% usually looks the same as the original.",
    "Optionally limit the longest side, which saves the most space on large photos.",
    "Press Compress images and compare the sizes before you download.",
  ],
  caveats: [
    "Compression is lossy: each save throws away a little detail.",
    "An image that is already well compressed may not get smaller. The result tells you when that happens, so you can keep the original.",
    "Metadata such as EXIF and GPS location is removed, which also saves a little space.",
    "PNG isn’t supported here. Convert it to JPEG or WebP first if you don’t need transparency.",
  ],
  faq: [
    {
      question: "Why is my compressed file bigger?",
      answer:
        "If the original was saved at a low quality, re-saving at a higher one adds data. Lower the quality, or keep the original.",
    },
    {
      question: "Are my images uploaded?",
      answer: "No. Compression happens in your browser.",
    },
    {
      question: "JPEG or WebP?",
      answer:
        "WebP is usually 25–35% smaller at the same quality and works in all modern browsers. JPEG opens everywhere, including older apps.",
    },
  ],
}

export default content
