import type { PDFDocumentProxy } from "pdfjs-dist"

type PdfJs = typeof import("pdfjs-dist")
let pdfjsPromise: Promise<PdfJs> | null = null

/** Load PDF.js in the browser, with its parsing worker. Loaded on first use only. */
export function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(
      new URL("../workers/pdfjs.worker.ts", import.meta.url),
      { type: "module" },
    )
    return pdfjs
  })
  return pdfjsPromise
}

export type OpenResult = { ok: true; pdf: PDFDocumentProxy } | { ok: false; error: string }

/** Open a PDF for viewing or rendering, with the fonts and decoders it may need. */
export async function openPdfForRendering(data: Uint8Array, name: string): Promise<OpenResult> {
  const pdfjs = await loadPdfJs()
  try {
    const pdf = await pdfjs.getDocument({
      data,
      cMapUrl: "/pdfjs/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "/pdfjs/standard_fonts/",
      wasmUrl: "/pdfjs/wasm/",
      iccUrl: "/pdfjs/iccs/",
      enableXfa: false,
    }).promise
    return { ok: true, pdf }
  } catch (error) {
    if ((error as { name?: string }).name === "PasswordException") {
      return {
        ok: false,
        error: `${name} is password-protected. Open it in a PDF reader, save an unprotected copy, and try again.`,
      }
    }
    return { ok: false, error: `${name} couldn't be opened. It may be damaged or not a real PDF.` }
  }
}
