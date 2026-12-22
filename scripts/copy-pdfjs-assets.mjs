// Copy the font, CMap and WebAssembly files PDF.js loads at runtime into public/pdfjs/,
// so PDFs with non-embedded fonts, Asian text or JPEG 2000 images render correctly.
// Runs before `next dev` and `next build`; the output folder is not committed.
import { cp, mkdir } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"

const require = createRequire(import.meta.url)
const source = path.dirname(require.resolve("pdfjs-dist/package.json"))
const target = path.join(process.cwd(), "public", "pdfjs")

await mkdir(target, { recursive: true })
for (const folder of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  await cp(path.join(source, folder), path.join(target, folder), { recursive: true })
}
console.log("Copied PDF.js assets to public/pdfjs")
