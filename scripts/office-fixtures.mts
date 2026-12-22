/**
 * Office golden fixtures (Phase 6). Run with: pnpm fixtures:office
 *
 * 1. Builds the binary fixtures (DOCX, ODT, XLSX, ODS, PPTX, ODP) from the readable flat-ODF
 *    sources in tests/fixtures/office/src, with LibreOffice.
 * 2. Converts each fixture with the real office processor and records the golden results:
 *    page count and a low-resolution render of every page (pdftoppm), plus the LibreOffice
 *    version they were made with. tests/server/office.test.ts compares against them.
 *
 * Re-run after any LibreOffice or font change (PROJECT_FLOW.md, Phase 8: fixture re-runs
 * before engine upgrades), review the new renders, and commit them.
 */
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readdir, rm, writeFile, copyFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { PDFDocument } from "pdf-lib"
import { readFile } from "node:fs/promises"
import { HARDENED_PROFILE, createOfficeProcessor } from "../workers/office/src/process"
import { FIXTURES, GOLDEN_TOOLS, libreOfficeVersion } from "./office-fixtures-list"

const root = path.resolve(import.meta.dirname, "..")
const dir = path.join(root, "tests/fixtures/office")
const golden = path.join(dir, "golden")

/** Render every page of a PDF to small greyscale PNGs. */
export function renderPages(pdf: string, prefix: string) {
  execFileSync("pdftoppm", ["-r", "30", "-gray", "-png", pdf, prefix])
}

async function main() {
  const work = await mkdtemp(path.join(tmpdir(), "office-fixtures-"))
  try {
    const profile = path.join(work, "profile")
    await mkdir(path.join(profile, "user"), { recursive: true })
    await writeFile(path.join(profile, "user", "registrymodifications.xcu"), HARDENED_PROFILE)
    for (const { source, outputs } of FIXTURES) {
      for (const format of outputs) {
        execFileSync("soffice", [
          `-env:UserInstallation=${pathToFileURL(profile).href}`,
          "--headless",
          "--norestore",
          "--convert-to",
          format,
          "--outdir",
          dir,
          path.join(dir, "src", source),
        ])
      }
    }

    await rm(golden, { recursive: true, force: true })
    await mkdir(golden, { recursive: true })
    const processor = createOfficeProcessor()
    const manifest: Record<string, { pages: number }> = {}
    for (const { tool, fixture } of GOLDEN_TOOLS) {
      const jobDir = await mkdtemp(path.join(work, `${tool}-`))
      const outDir = path.join(jobDir, "out")
      await mkdir(outDir)
      const input = path.join(jobDir, "input")
      await copyFile(path.join(dir, fixture), input)
      const { outputs } = await processor({
        toolId: tool,
        options: {},
        inputs: [{ path: input, name: fixture, format: path.extname(fixture).slice(1) }],
        outDir,
        limits: { maxBytes: 50 * 1024 ** 2, maxFiles: 5 },
      })
      const pdf = outputs[0].path
      manifest[tool] = {
        pages: (await PDFDocument.load(await readFile(pdf))).getPageCount(),
      }
      renderPages(pdf, path.join(golden, tool))
    }
    await writeFile(
      path.join(golden, "manifest.json"),
      `${JSON.stringify({ libreoffice: libreOfficeVersion(), tools: manifest }, null, 2)}\n`,
    )
    console.log("Golden fixtures written:", (await readdir(golden)).join(", "))
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
