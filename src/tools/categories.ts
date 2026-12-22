import type { Category, CategoryId } from "./types"

/** In display order. Only in-scope categories: no audio or video. */
export const CATEGORIES: readonly Category[] = [
  {
    id: "pdf",
    slug: "pdf",
    name: "PDF tools",
    title: "PDF tools: merge, split and organize PDFs",
    description:
      "Merge, split, rotate, number and organize PDF pages in your browser. Your files are processed on your device and never uploaded.",
    detail: "Merge, split, rotate and organize PDFs.",
    tint: "lavender",
  },
  {
    id: "image",
    slug: "image",
    name: "Image tools",
    title: "Image tools: convert, resize and crop images",
    description:
      "Convert between JPEG, PNG and WebP, resize, crop and compress images in your browser, with no upload and no sign-up.",
    detail: "Resize, crop and convert your images.",
    tint: "peach",
  },
  {
    id: "document",
    slug: "document",
    name: "Document tools",
    title: "Document tools: convert Word and ODT files",
    description:
      "Convert Word and OpenDocument text files to PDF. Clear notes on what layout and fonts carry over.",
    detail: "Make everyday document formats work together.",
    tint: "mint",
  },
  {
    id: "spreadsheet",
    slug: "spreadsheet",
    name: "Spreadsheet tools",
    title: "Spreadsheet tools: convert XLSX, ODS and CSV",
    description:
      "Move between Excel, OpenDocument and CSV spreadsheets, and turn sheets into PDFs, with clear notes on formulas and layout.",
    detail: "Move between tables and spreadsheet formats.",
    tint: "lime",
  },
  {
    id: "data",
    slug: "data",
    name: "Data tools",
    title: "Data tools: format JSON, convert YAML and CSV",
    description:
      "Format and validate JSON, convert between JSON and YAML, and switch CSV and TSV files, all in your browser.",
    detail: "Format JSON and switch between JSON, YAML, CSV and TSV.",
    tint: "blue",
  },
  {
    id: "archive",
    slug: "archive",
    name: "Archive tools",
    title: "Archive tools: create and extract ZIP files",
    description:
      "Pack files into a ZIP or safely extract one, with limits that protect against oversized and malicious archives.",
    detail: "Pack and unpack ZIP and TAR files safely.",
    tint: "pink",
  },
]

export function getCategory(slug: string): Category | undefined {
  return CATEGORIES.find((c) => c.slug === slug)
}

export function getCategoryById(id: CategoryId): Category {
  const category = CATEGORIES.find((c) => c.id === id)
  if (!category) throw new Error(`Unknown category: ${id}`)
  return category
}

export function categoryPath(category: Category): string {
  return `/tools/${category.slug}`
}
