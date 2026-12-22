import { CATEGORIES, getCategory, getCategoryById } from "./categories"
import { TOOL_CONTENT } from "./content"
import type { Category, CategoryId, ToolContent, ToolDef } from "./types"

const MB = 1024 * 1024

/**
 * Browser limits per tool family. These are the Phase 0 proposals (docs/file-platform/01-prd.md);
 * benchmark on a mid-range phone before a tool goes live.
 */
/** Server limits (Phase 4). Provisional: load tests set the published values. */
export const SERVER_LIMITS = {
  image: { maxBytes: 200 * MB, maxFiles: 20, maxPixels: 268_000_000 },
  pdf: { maxBytes: 500 * MB, maxFiles: 1, maxPages: 2000 },
} as const

export const LIMITS = {
  data: { maxBytes: 10 * MB, maxFiles: 1 },
  image: { maxBytes: 25 * MB, maxFiles: 20, maxPixels: 50_000_000 },
  pdf: { maxBytes: 100 * MB, maxFiles: 1, maxPages: 500 },
  /** Server tools arrive in Phase 4 and later; final caps are set then. */
  server: { maxBytes: 50 * MB, maxFiles: 1 },
  /** Office conversion on the server (Phase 6): provisional until measured on staging. */
  office: { maxBytes: 50 * MB, maxFiles: 5, maxPages: 2000 },
} as const

/**
 * Office conversions need the server (LibreOffice). They go live only when this deployment has
 * the processing API and the office worker; otherwise their pages stay unlisted and noindex.
 */
const OFFICE_LIVE =
  Boolean(process.env.NEXT_PUBLIC_API_URL) && process.env.NEXT_PUBLIC_OFFICE_TOOLS === "true"
const officeStatus = OFFICE_LIVE ? "live" : "planned"

function officeTool(
  tool: Pick<
    ToolDef,
    "id" | "category" | "name" | "title" | "description" | "tagline" | "inputs" | "outputs"
  >,
): ToolDef {
  return {
    ...tool,
    slug: tool.id,
    processing: "server",
    limits: LIMITS.office,
    server: LIMITS.office,
    status: officeStatus,
  }
}

/**
 * The single source of truth for every tool. Routes, the sitemap, navigation and related
 * tools are all generated from this list. Add a tool here with status "planned", build it,
 * then set it to "live" (see PROJECT_FLOW.md, Phase 2 per-tool workflow).
 */
export const TOOLS: readonly ToolDef[] = [
  // PDF (Phase 2c, browser)
  {
    id: "merge-pdf",
    category: "pdf",
    slug: "merge-pdf",
    name: "Merge PDF",
    title: "Merge PDF files online, free and private",
    description:
      "Combine several PDFs into one file and put them in the order you want. Runs in your browser, so your files are never uploaded.",
    tagline: "Put pages together",
    inputs: ["pdf"],
    outputs: ["pdf"],
    processing: "browser",
    limits: { ...LIMITS.pdf, maxFiles: 20 },
    server: { ...SERVER_LIMITS.pdf, maxFiles: 20 },
    status: "live",
  },
  {
    id: "split-pdf",
    category: "pdf",
    slug: "split-pdf",
    name: "Split PDF",
    title: "Split a PDF or extract pages",
    description:
      "Pull out the pages you need, or split a PDF into several files by page range. Processed on your device, never uploaded.",
    tagline: "Take pages apart",
    inputs: ["pdf"],
    outputs: ["pdf"],
    processing: "browser",
    limits: LIMITS.pdf,
    server: SERVER_LIMITS.pdf,
    status: "live",
  },
  {
    id: "organize-pdf",
    category: "pdf",
    slug: "organize-pdf",
    name: "Organize PDF",
    title: "Organize PDF pages: reorder, delete, rotate",
    description:
      "See every page of a PDF, then drag to reorder, delete or rotate pages before saving a new copy. Works in your browser.",
    tagline: "Reorder and tidy pages",
    inputs: ["pdf"],
    outputs: ["pdf"],
    processing: "browser",
    limits: LIMITS.pdf,
    server: SERVER_LIMITS.pdf,
    status: "live",
  },
  {
    id: "rotate-pdf",
    category: "pdf",
    slug: "rotate-pdf",
    name: "Rotate PDF",
    title: "Rotate PDF pages online",
    description:
      "Turn a whole PDF or only the pages you pick by 90 or 180 degrees, then download the fixed file. No upload needed.",
    tagline: "Fix sideways pages",
    inputs: ["pdf"],
    outputs: ["pdf"],
    processing: "browser",
    limits: LIMITS.pdf,
    server: SERVER_LIMITS.pdf,
    status: "live",
  },
  {
    id: "add-page-numbers",
    category: "pdf",
    slug: "add-page-numbers",
    name: "Add page numbers",
    title: "Add page numbers to a PDF",
    description:
      "Number the pages of a PDF and choose the position, starting number and size. Your document stays on your device.",
    tagline: "Number every page",
    inputs: ["pdf"],
    outputs: ["pdf"],
    processing: "browser",
    limits: LIMITS.pdf,
    server: SERVER_LIMITS.pdf,
    status: "live",
  },
  {
    id: "add-watermark",
    category: "pdf",
    slug: "add-watermark",
    name: "Add watermark",
    title: "Add a text watermark to a PDF",
    description:
      "Stamp text such as DRAFT or CONFIDENTIAL across PDF pages. A watermark is not redaction: the text underneath stays readable.",
    tagline: "Stamp text on pages",
    inputs: ["pdf"],
    outputs: ["pdf"],
    processing: "browser",
    limits: LIMITS.pdf,
    server: SERVER_LIMITS.pdf,
    status: "live",
  },
  {
    id: "images-to-pdf",
    category: "pdf",
    slug: "images-to-pdf",
    name: "Images to PDF",
    title: "Convert JPG and PNG images to PDF",
    description:
      "Turn JPG and PNG images into a single PDF, one image per page, with your choice of page size and orientation.",
    tagline: "Images into one file",
    inputs: ["jpeg", "png"],
    outputs: ["pdf"],
    processing: "browser",
    limits: { maxBytes: LIMITS.image.maxBytes, maxFiles: 50, maxPixels: LIMITS.image.maxPixels },
    server: { maxBytes: 50 * MB, maxFiles: 50, maxPixels: SERVER_LIMITS.image.maxPixels },
    status: "live",
  },
  {
    id: "pdf-to-images",
    category: "pdf",
    slug: "pdf-to-images",
    name: "PDF to images",
    title: "Convert PDF pages to PNG or JPG images",
    description:
      "Save each page of a PDF as a PNG or JPG image at the resolution you choose, downloaded together as a ZIP.",
    tagline: "Pages as pictures",
    inputs: ["pdf"],
    outputs: ["png", "jpeg"],
    processing: "browser",
    limits: LIMITS.pdf,
    status: "live",
  },

  // Images (Phase 2b, browser)
  {
    id: "convert-image",
    category: "image",
    slug: "convert-image",
    name: "Convert image",
    title: "Convert images between JPG, PNG and WebP",
    description:
      "Change images between JPG, PNG and WebP in your browser. Choose a background colour when transparency can't be kept.",
    tagline: "Switch image formats",
    inputs: ["jpeg", "png", "webp"],
    outputs: ["jpeg", "png", "webp"],
    processing: "browser",
    limits: LIMITS.image,
    server: SERVER_LIMITS.image,
    status: "live",
  },
  {
    id: "resize-image",
    category: "image",
    slug: "resize-image",
    name: "Resize image",
    title: "Resize images to exact pixel dimensions",
    description:
      "Set a new width and height for JPG, PNG and WebP images, keep the aspect ratio, and download the result. No upload.",
    tagline: "Get the right dimensions",
    inputs: ["jpeg", "png", "webp"],
    outputs: ["jpeg", "png", "webp"],
    processing: "browser",
    limits: LIMITS.image,
    server: SERVER_LIMITS.image,
    status: "live",
  },
  {
    id: "crop-rotate-image",
    category: "image",
    slug: "crop-rotate-image",
    name: "Crop and rotate image",
    title: "Crop, rotate and flip images online",
    description:
      "Crop an image to the area you want, rotate it by 90 degrees or flip it, then save it as JPG, PNG or WebP.",
    tagline: "Frame it just right",
    inputs: ["jpeg", "png", "webp"],
    outputs: ["jpeg", "png", "webp"],
    processing: "browser",
    limits: { ...LIMITS.image, maxFiles: 1 },
    server: { ...SERVER_LIMITS.image, maxFiles: 1 },
    status: "live",
  },
  {
    id: "compress-image",
    category: "image",
    slug: "compress-image",
    name: "Compress image",
    title: "Compress JPG and WebP images",
    description:
      "Make JPG and WebP images smaller with a quality slider, and compare the size before and after you download.",
    tagline: "Smaller image files",
    inputs: ["jpeg", "webp"],
    outputs: ["jpeg", "webp"],
    processing: "browser",
    limits: LIMITS.image,
    server: SERVER_LIMITS.image,
    status: "live",
  },

  // Data (Phase 2a, browser)
  {
    id: "json-formatter",
    category: "data",
    slug: "json-formatter",
    name: "JSON formatter",
    title: "JSON formatter and validator",
    description:
      "Pretty-print or minify JSON and find syntax errors by line and column. Paste text or open a file; nothing leaves your browser.",
    tagline: "Tidy and check JSON",
    inputs: ["json"],
    outputs: ["json"],
    processing: "browser",
    limits: LIMITS.data,
    status: "live",
  },
  {
    id: "json-to-yaml",
    category: "data",
    slug: "json-to-yaml",
    name: "JSON to YAML",
    title: "Convert JSON to YAML",
    description:
      "Turn JSON into clean, readable YAML. Paste text or open a file, then copy or download the result. Runs in your browser.",
    tagline: "JSON in, YAML out",
    inputs: ["json"],
    outputs: ["yaml"],
    processing: "browser",
    limits: LIMITS.data,
    status: "live",
  },
  {
    id: "yaml-to-json",
    category: "data",
    slug: "yaml-to-json",
    name: "YAML to JSON",
    title: "Convert YAML to JSON",
    description:
      "Turn YAML into JSON with safe parsing: custom tags are rejected and aliases are limited. Runs entirely in your browser.",
    tagline: "YAML in, JSON out",
    inputs: ["yaml"],
    outputs: ["json"],
    processing: "browser",
    limits: LIMITS.data,
    status: "live",
  },
  {
    id: "csv-to-tsv",
    category: "data",
    slug: "csv-to-tsv",
    name: "CSV to TSV",
    title: "Convert CSV to TSV (tab-separated)",
    description:
      "Change comma-separated files to tab-separated, with control over delimiters and quoting. Formulas are never run.",
    tagline: "Commas to tabs",
    inputs: ["csv"],
    outputs: ["tsv"],
    processing: "browser",
    limits: LIMITS.data,
    status: "live",
  },
  {
    id: "tsv-to-csv",
    category: "data",
    slug: "tsv-to-csv",
    name: "TSV to CSV",
    title: "Convert TSV to CSV (comma-separated)",
    description:
      "Change tab-separated files to comma-separated CSV with correct quoting, ready for spreadsheets. Runs in your browser.",
    tagline: "Tabs to commas",
    inputs: ["tsv"],
    outputs: ["csv"],
    processing: "browser",
    limits: LIMITS.data,
    status: "live",
  },

  // Documents, spreadsheets and presentations (Phase 6, server: LibreOffice)
  officeTool({
    id: "docx-to-pdf",
    category: "document",
    name: "Word to PDF",
    title: "Convert Word (DOCX) to PDF",
    description:
      "Turn Word documents into PDFs that look the same everywhere, with notes on fonts and layout features that may change.",
    tagline: "Share documents as PDF",
    inputs: ["docx"],
    outputs: ["pdf"],
  }),
  officeTool({
    id: "odt-to-pdf",
    category: "document",
    name: "ODT to PDF",
    title: "Convert OpenDocument Text (ODT) to PDF",
    description:
      "Turn LibreOffice and OpenOffice text documents into PDFs, with notes on fonts and layout features that may change.",
    tagline: "OpenDocument to PDF",
    inputs: ["odt"],
    outputs: ["pdf"],
  }),
  officeTool({
    id: "pptx-to-pdf",
    category: "document",
    name: "PowerPoint to PDF",
    title: "Convert PowerPoint (PPTX) to PDF",
    description:
      "Turn PowerPoint presentations into PDFs with one slide per page, with notes on animations, fonts and embedded media.",
    tagline: "Slides as a PDF",
    inputs: ["pptx"],
    outputs: ["pdf"],
  }),
  officeTool({
    id: "odp-to-pdf",
    category: "document",
    name: "ODP to PDF",
    title: "Convert OpenDocument Presentation (ODP) to PDF",
    description:
      "Turn LibreOffice Impress presentations into PDFs with one slide per page, with notes on what doesn't carry over.",
    tagline: "Impress slides as PDF",
    inputs: ["odp"],
    outputs: ["pdf"],
  }),
  officeTool({
    id: "xlsx-to-pdf",
    category: "spreadsheet",
    name: "Excel to PDF",
    title: "Convert Excel (XLSX) spreadsheets to PDF",
    description:
      "Turn Excel sheets into PDFs for sharing and printing, with notes on page breaks, wide sheets and formulas.",
    tagline: "Sheets ready to print",
    inputs: ["xlsx"],
    outputs: ["pdf"],
  }),
  officeTool({
    id: "ods-to-pdf",
    category: "spreadsheet",
    name: "ODS to PDF",
    title: "Convert OpenDocument Spreadsheet (ODS) to PDF",
    description:
      "Turn LibreOffice Calc spreadsheets into PDFs for sharing and printing, with notes on page breaks and wide sheets.",
    tagline: "Calc sheets to PDF",
    inputs: ["ods"],
    outputs: ["pdf"],
  }),
  officeTool({
    id: "xlsx-to-csv",
    category: "spreadsheet",
    name: "Excel to CSV",
    title: "Convert Excel (XLSX) to CSV",
    description:
      "Export each sheet of an Excel workbook as a UTF-8 CSV file, using the values shown in the cells.",
    tagline: "Workbook to plain data",
    inputs: ["xlsx"],
    outputs: ["csv"],
  }),
  officeTool({
    id: "ods-to-csv",
    category: "spreadsheet",
    name: "ODS to CSV",
    title: "Convert OpenDocument Spreadsheet (ODS) to CSV",
    description:
      "Export each sheet of a LibreOffice Calc spreadsheet as a UTF-8 CSV file, using the values shown in the cells.",
    tagline: "Calc sheets to data",
    inputs: ["ods"],
    outputs: ["csv"],
  }),
  {
    id: "csv-to-xlsx",
    category: "spreadsheet",
    slug: "csv-to-xlsx",
    name: "CSV to Excel",
    title: "Convert CSV to Excel (XLSX)",
    description:
      "Turn a CSV file into an Excel workbook in your browser, keeping text such as leading zeros intact and never running formulas.",
    tagline: "Tables into a workbook",
    inputs: ["csv"],
    outputs: ["xlsx"],
    processing: "browser",
    limits: LIMITS.data,
    status: "live",
  },

  // Archives (Phase 7)
  {
    id: "create-zip",
    category: "archive",
    slug: "create-zip",
    name: "Create ZIP",
    title: "Create a ZIP file from several files",
    description:
      "Pack several files into one ZIP archive that is easy to send and store. Clear limits on file count and total size.",
    tagline: "Pack files together",
    inputs: ["pdf", "jpeg", "png", "webp", "json", "csv"],
    outputs: ["zip"],
    processing: "server",
    limits: { ...LIMITS.server, maxFiles: 50 },
    status: "planned",
  },
  {
    id: "extract-zip",
    category: "archive",
    slug: "extract-zip",
    name: "Extract ZIP",
    title: "Extract files from a ZIP archive safely",
    description:
      "Open a ZIP archive and download the files inside, with protection against oversized and malicious archives.",
    tagline: "Unpack an archive",
    inputs: ["zip"],
    outputs: ["zip"],
    processing: "server",
    limits: LIMITS.server,
    status: "planned",
  },
]

export function toolPath(tool: ToolDef): string {
  return `/tools/${getCategoryById(tool.category).slug}/${tool.slug}`
}

export function getToolById(id: string): ToolDef | undefined {
  return TOOLS.find((t) => t.id === id)
}

/** A tool page that may render: live or planned. Disabled and unknown tools 404. */
export function getTool(categorySlug: string, toolSlug: string): ToolDef | undefined {
  const category = getCategory(categorySlug)
  if (!category) return undefined
  return TOOLS.find(
    (t) => t.category === category.id && t.slug === toolSlug && t.status !== "disabled",
  )
}

export function isLive(tool: ToolDef): boolean {
  return tool.status === "live"
}

/** Tools shown in a category, live first. Disabled tools are never listed. */
export function toolsInCategory(id: CategoryId): ToolDef[] {
  return TOOLS.filter((t) => t.category === id && t.status !== "disabled").sort(
    (a, b) => Number(isLive(b)) - Number(isLive(a)),
  )
}

export function liveTools(): ToolDef[] {
  return TOOLS.filter(isLive)
}

/** A category page is indexed and linked as "N tools" once it has at least one live tool. */
export function liveToolCount(id: CategoryId): number {
  return TOOLS.filter((t) => t.category === id && isLive(t)).length
}

export function isCategoryLive(category: Category): boolean {
  return liveToolCount(category.id) > 0
}

/** Live tools in the same category, for "related tools" links. */
export function relatedTools(tool: ToolDef, limit = 4): ToolDef[] {
  return TOOLS.filter((t) => t.category === tool.category && t.id !== tool.id && isLive(t)).slice(
    0,
    limit,
  )
}

export function getToolContent(tool: ToolDef): ToolContent | undefined {
  return TOOL_CONTENT[tool.id]
}

export { CATEGORIES }
