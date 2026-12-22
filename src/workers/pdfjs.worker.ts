/// <reference lib="webworker" />
// PDF.js parses documents in this worker; importing it here lets the bundler include it.
import "pdfjs-dist/build/pdf.worker.min.mjs"
