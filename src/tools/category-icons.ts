import {
  FileArchive,
  FileBraces,
  FileImage,
  FileSpreadsheet,
  FileText,
  type LucideIcon,
} from "lucide-react"
import type { CategoryId } from "./types"

/** Kept apart from categories.ts so the registry stays plain data. */
export const CATEGORY_ICONS: Record<CategoryId, LucideIcon> = {
  pdf: FileText,
  image: FileImage,
  document: FileText,
  spreadsheet: FileSpreadsheet,
  data: FileBraces,
  archive: FileArchive,
}
