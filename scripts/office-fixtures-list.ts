import { execFileSync } from "node:child_process"

/** Office golden fixtures (Phase 6): sources, and the conversions with golden renders. */
export const FIXTURES = [
  { source: "document.fodt", outputs: ["docx", "odt"] },
  { source: "workbook.fods", outputs: ["xlsx", "ods"] },
  { source: "slides.fodp", outputs: ["pptx", "odp"] },
] as const

export const GOLDEN_TOOLS = [
  { tool: "docx-to-pdf", fixture: "document.docx" },
  { tool: "odt-to-pdf", fixture: "document.odt" },
  { tool: "xlsx-to-pdf", fixture: "workbook.xlsx" },
  { tool: "ods-to-pdf", fixture: "workbook.ods" },
  { tool: "pptx-to-pdf", fixture: "slides.pptx" },
  { tool: "odp-to-pdf", fixture: "slides.odp" },
] as const

export function libreOfficeVersion(binary = "soffice") {
  return execFileSync(binary, ["--version"]).toString().trim().split(/\s+/)[1] ?? "unknown"
}
