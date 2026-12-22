import mergePdf from "./merge-pdf/content"
import splitPdf from "./split-pdf/content"
import organizePdf from "./organize-pdf/content"
import rotatePdf from "./rotate-pdf/content"
import addPageNumbers from "./add-page-numbers/content"
import addWatermark from "./add-watermark/content"
import imagesToPdf from "./images-to-pdf/content"
import pdfToImages from "./pdf-to-images/content"
import compressImage from "./compress-image/content"
import convertImage from "./convert-image/content"
import cropRotateImage from "./crop-rotate-image/content"
import csvToTsv from "./csv-to-tsv/content"
import csvToXlsx from "./csv-to-xlsx/content"
import docxToPdf from "./docx-to-pdf/content"
import odpToPdf from "./odp-to-pdf/content"
import odsToCsv from "./ods-to-csv/content"
import odsToPdf from "./ods-to-pdf/content"
import odtToPdf from "./odt-to-pdf/content"
import pptxToPdf from "./pptx-to-pdf/content"
import xlsxToCsv from "./xlsx-to-csv/content"
import xlsxToPdf from "./xlsx-to-pdf/content"
import jsonFormatter from "./json-formatter/content"
import jsonToYaml from "./json-to-yaml/content"
import resizeImage from "./resize-image/content"
import tsvToCsv from "./tsv-to-csv/content"
import type { ToolContent } from "./types"
import yamlToJson from "./yaml-to-json/content"

/**
 * Page copy for live tools, keyed by tool id. Each tool keeps its copy in
 * src/tools/<tool-id>/content.ts and is registered here. A unit test fails if a live tool
 * has no entry.
 */
export const TOOL_CONTENT: Record<string, ToolContent> = {
  "json-formatter": jsonFormatter,
  "json-to-yaml": jsonToYaml,
  "yaml-to-json": yamlToJson,
  "csv-to-tsv": csvToTsv,
  "tsv-to-csv": tsvToCsv,
  "csv-to-xlsx": csvToXlsx,
  "docx-to-pdf": docxToPdf,
  "odt-to-pdf": odtToPdf,
  "pptx-to-pdf": pptxToPdf,
  "odp-to-pdf": odpToPdf,
  "xlsx-to-pdf": xlsxToPdf,
  "ods-to-pdf": odsToPdf,
  "xlsx-to-csv": xlsxToCsv,
  "ods-to-csv": odsToCsv,
  "convert-image": convertImage,
  "resize-image": resizeImage,
  "crop-rotate-image": cropRotateImage,
  "compress-image": compressImage,
  "merge-pdf": mergePdf,
  "split-pdf": splitPdf,
  "organize-pdf": organizePdf,
  "rotate-pdf": rotatePdf,
  "add-page-numbers": addPageNumbers,
  "add-watermark": addWatermark,
  "images-to-pdf": imagesToPdf,
  "pdf-to-images": pdfToImages,
}
