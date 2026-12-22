import type { FileFormat } from "./types"

export type FormatInfo = {
  label: string
  /** Lowercase, with the dot. The first one is used for output file names. */
  extensions: string[]
  mimeTypes: string[]
}

export const FORMATS: Record<FileFormat, FormatInfo> = {
  pdf: { label: "PDF", extensions: [".pdf"], mimeTypes: ["application/pdf"] },
  jpeg: { label: "JPEG", extensions: [".jpg", ".jpeg"], mimeTypes: ["image/jpeg"] },
  png: { label: "PNG", extensions: [".png"], mimeTypes: ["image/png"] },
  webp: { label: "WebP", extensions: [".webp"], mimeTypes: ["image/webp"] },
  json: { label: "JSON", extensions: [".json"], mimeTypes: ["application/json"] },
  yaml: {
    label: "YAML",
    extensions: [".yaml", ".yml"],
    mimeTypes: ["application/yaml", "text/yaml"],
  },
  csv: { label: "CSV", extensions: [".csv"], mimeTypes: ["text/csv"] },
  tsv: { label: "TSV", extensions: [".tsv"], mimeTypes: ["text/tab-separated-values"] },
  docx: {
    label: "Word (DOCX)",
    extensions: [".docx"],
    mimeTypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  },
  odt: {
    label: "OpenDocument Text",
    extensions: [".odt"],
    mimeTypes: ["application/vnd.oasis.opendocument.text"],
  },
  xlsx: {
    label: "Excel (XLSX)",
    extensions: [".xlsx"],
    mimeTypes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  },
  ods: {
    label: "OpenDocument Spreadsheet",
    extensions: [".ods"],
    mimeTypes: ["application/vnd.oasis.opendocument.spreadsheet"],
  },
  pptx: {
    label: "PowerPoint (PPTX)",
    extensions: [".pptx"],
    mimeTypes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  },
  odp: {
    label: "OpenDocument Presentation",
    extensions: [".odp"],
    mimeTypes: ["application/vnd.oasis.opendocument.presentation"],
  },
  zip: { label: "ZIP", extensions: [".zip"], mimeTypes: ["application/zip"] },
  tar: { label: "TAR", extensions: [".tar"], mimeTypes: ["application/x-tar"] },
}

/** Value for an <input type="file" accept="…"> attribute. */
export function acceptAttribute(formats: FileFormat[]): string {
  return formats.flatMap((f) => [...FORMATS[f].extensions, ...FORMATS[f].mimeTypes]).join(",")
}

export function formatLabels(formats: FileFormat[]): string {
  return formats.map((f) => FORMATS[f].label).join(", ")
}
