/**
 * Types for the tool registry. Audio and video are deliberately not categories or formats:
 * they are out of scope (see PROJECT_FLOW.md, section 1).
 */

export const CATEGORY_IDS = ["pdf", "image", "document", "spreadsheet", "data", "archive"] as const
export type CategoryId = (typeof CATEGORY_IDS)[number]

export type FileFormat =
  | "pdf"
  | "jpeg"
  | "png"
  | "webp"
  | "json"
  | "yaml"
  | "csv"
  | "tsv"
  | "docx"
  | "odt"
  | "xlsx"
  | "ods"
  | "pptx"
  | "odp"
  | "zip"
  | "tar"

/** live: built, linked and indexed. planned: page exists for development, noindex and unlinked. disabled: 404. */
export type ToolStatus = "live" | "planned" | "disabled"

export type ToolLimits = {
  /** Largest single file, in bytes. */
  maxBytes: number
  /** Most files in one run. */
  maxFiles: number
  maxPages?: number
  /** Largest image, in pixels (width × height), checked before decoding. */
  maxPixels?: number
}

export type ToolDef = {
  /** Stable id, also the folder name under src/tools/. */
  id: string
  category: CategoryId
  /** URL segment: /tools/<category>/<slug>. */
  slug: string
  /** Short name for headings, cards and breadcrumbs, e.g. "Merge PDF". */
  name: string
  /** Page title without the site suffix; the full title must stay within 60 characters. */
  title: string
  /** Meta description, at most 160 characters. */
  description: string
  /** A few words for cards, e.g. "Put pages together". */
  tagline: string
  inputs: FileFormat[]
  outputs: FileFormat[]
  processing: "browser" | "server"
  /** Browser limits (or server limits for server-only tools). */
  limits: ToolLimits
  /**
   * Larger limits when the file goes to the server (Phase 4). Files above `limits` but within
   * these are offered server processing; the page says so before anything is uploaded.
   * Provisional until load tests set the published values.
   */
  server?: ToolLimits
  status: ToolStatus
}

export type Category = {
  id: CategoryId
  slug: string
  /** "PDF tools" */
  name: string
  /** Page title without the site suffix. */
  title: string
  /** Meta description, at most 160 characters. */
  description: string
  /** One line for category cards. */
  detail: string
  tint: "lavender" | "peach" | "mint" | "lime" | "blue" | "pink"
}

/** Long-form page copy for a live tool; lives in src/tools/<tool-id>/content.ts. */
export type ToolContent = {
  intro: string
  steps: string[]
  caveats: string[]
  faq: { question: string; answer: string }[]
}
