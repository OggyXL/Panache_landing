import { execFileSync, spawnSync } from "node:child_process"
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { PDFDocument } from "pdf-lib"
import sharp from "sharp"
import { afterEach, describe, expect, it } from "vitest"
import { createServices, handleJob, handleValidation, loadConfig } from "@filemora/server"
import { buildApp } from "../../apps/api/src/app"
import {
  HARDENED_PROFILE,
  createOfficeProcessor,
  processOffice,
} from "../../workers/office/src/process"
import { GOLDEN_TOOLS, libreOfficeVersion } from "../../scripts/office-fixtures-list"
import { csvToXlsx } from "../../src/tools/csv-to-xlsx/process"
import { csvToXlsxOptions } from "../../src/tools/csv-to-xlsx/schema"

/**
 * Office conversion (Phase 6) with the real LibreOffice. Skipped where LibreOffice or poppler
 * (pdftoppm, pdftotext) isn't installed; CI runs it in the "office" job.
 */
const available = (cmd: string, args: string[]) => spawnSync(cmd, args).status === 0
const HAS_LIBREOFFICE = available("soffice", ["--version"])
const HAS_POPPLER = available("pdftotext", ["-v"]) && available("pdftoppm", ["-v"])

const FIXTURES = path.resolve(import.meta.dirname, "../fixtures/office")
const cleanup: (() => Promise<void>)[] = []
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()!()
})

async function workspace() {
  const dir = await mkdtemp(path.join(tmpdir(), "filemora-office-"))
  cleanup.push(() => rm(dir, { recursive: true, force: true }))
  const outDir = path.join(dir, "out")
  await mkdir(outDir)
  return { dir, outDir }
}

/** Run the processor the way the worker does: inputs copied into a scratch folder. */
async function convert(
  toolId: string,
  files: { path: string; name: string; format: string }[],
  options: Record<string, unknown> = {},
  processor = processOffice,
  timeoutMs = 120_000,
) {
  const { dir, outDir } = await workspace()
  const inputs = []
  for (const [i, file] of files.entries()) {
    const target = path.join(dir, `in-${i}`)
    await copyFile(file.path, target)
    inputs.push({ ...file, path: target })
  }
  const result = await processor({
    toolId,
    options,
    inputs,
    outDir,
    limits: { maxBytes: 50 * 1024 ** 2, maxFiles: 5 },
    timeoutMs,
  })
  return { ...result, dir }
}

const fixture = (name: string) => ({
  path: path.join(FIXTURES, name),
  name,
  format: path.extname(name).slice(1),
})

const pdfText = (file: string) =>
  execFileSync("pdftotext", ["-layout", file, "-"]).toString().replace(/\s+/g, " ")

/** Fraction of pixels that differ noticeably between two greyscale renders. */
async function difference(a: string, b: string) {
  const left = sharp(a).greyscale()
  const { width, height } = await left.metadata()
  const [x, y] = await Promise.all([
    left.raw().toBuffer(),
    sharp(b).greyscale().resize(width, height, { fit: "fill" }).raw().toBuffer(),
  ])
  let differing = 0
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 64) differing++
  return differing / x.length
}

describe.skipIf(!HAS_LIBREOFFICE || !HAS_POPPLER)(
  "office conversion (LibreOffice)",
  { timeout: 90_000 },
  () => {
    const manifest = JSON.parse(
      spawnSync("cat", [path.join(FIXTURES, "golden/manifest.json")]).stdout.toString() || "{}",
    ) as { libreoffice: string; tools: Record<string, { pages: number }> }
    const sameEngine = HAS_LIBREOFFICE && manifest.libreoffice === libreOfficeVersion()

    const EXPECTED_TEXT: Record<string, string[]> = {
      document: ["Quarterly report", "bold", "café, naïve, Ωmega", "North", "1,204", "Second page"],
      workbook: ["Region", "Nord-Est", "007", "1204", "2191.5", "Text with, a comma"],
      slides: ["Filemora roadmap", "Slide one of two", "Next steps", "Ωmega and café"],
    }

    it.each(GOLDEN_TOOLS)("$tool matches the golden fixture", async ({ tool, fixture: name }) => {
      const { outputs, dir } = await convert(tool, [fixture(name)])
      expect(outputs).toHaveLength(1)
      expect(outputs[0]).toMatchObject({
        name: name.replace(/\.\w+$/, ".pdf"),
        format: "pdf",
        contentType: "application/pdf",
      })
      const pdf = await PDFDocument.load(await readFile(outputs[0].path))
      expect(pdf.getPageCount()).toBe(manifest.tools[tool].pages)

      const text = pdfText(outputs[0].path)
      for (const phrase of EXPECTED_TEXT[name.split(".")[0]]) expect(text, phrase).toContain(phrase)

      // Visual comparison against renders made with the same LibreOffice version. After an
      // engine upgrade, re-run `pnpm fixtures:office`, review the renders and commit them.
      if (sameEngine) {
        const prefix = path.join(dir, "render")
        execFileSync("pdftoppm", ["-r", "30", "-gray", "-png", outputs[0].path, prefix])
        for (let page = 1; page <= manifest.tools[tool].pages; page++) {
          const diff = await difference(
            `${prefix}-${page}.png`,
            path.join(FIXTURES, "golden", `${tool}-${page}.png`),
          )
          expect(diff, `${tool} page ${page}`).toBeLessThan(0.01)
        }
      }
    })

    it("exports every sheet to its own UTF-8 CSV, with values as shown", async () => {
      for (const name of ["workbook.xlsx", "workbook.ods"]) {
        const tool = name.endsWith("xlsx") ? "xlsx-to-csv" : "ods-to-csv"
        const { outputs } = await convert(tool, [fixture(name)])
        expect(outputs.map((o) => o.name).sort()).toEqual([
          "workbook-Notes.csv",
          "workbook-Sales 2026.csv",
        ])
        const read = async (file: string) =>
          readFile(outputs.find((o) => o.name === file)!.path, "utf8")
        expect(await read("workbook-Sales 2026.csv")).toBe(
          "Region,Code,Units\nNord-Est,007,1204\nSud,012,987.5\nTotal,,2191.5\n",
        )
        expect(await read("workbook-Notes.csv")).toBe(
          '"Text with, a comma and ""quotes"""\n=1+1 is text here\nÜnïcödé ✓\n',
        )
      }
    })

    it("exports only the first sheet, with another separator, when asked", async () => {
      const { outputs } = await convert("xlsx-to-csv", [fixture("workbook.xlsx")], {
        sheets: "first",
        delimiter: "semicolon",
      })
      expect(outputs.map((o) => o.name)).toEqual(["workbook.csv"])
      expect(await readFile(outputs[0].path, "utf8")).toContain("Nord-Est;007;1204")
    })

    it("reads the browser-built CSV to Excel workbook exactly as written", async () => {
      // The XLSX our browser tool writes, opened by a real spreadsheet engine.
      const csv = 'Code,Units,Note\n007,1204,=1+1\n012,-3.5,"a, b"\n'
      const result = csvToXlsx(csv, csvToXlsxOptions.parse({}), "Data")
      if (!result.ok) throw new Error(result.error.message)
      const { dir } = await workspace()
      const file = path.join(dir, "built.xlsx")
      await writeFile(file, result.bytes)
      const { outputs } = await convert("xlsx-to-csv", [
        { path: file, name: "built.xlsx", format: "xlsx" },
      ])
      expect(outputs.map((o) => o.name)).toEqual(["built-Data.csv"])
      expect(await readFile(outputs[0].path, "utf8")).toBe(
        'Code,Units,Note\n007,1204,=1+1\n012,-3.5,"a, b"\n',
      )
    })

    it("refuses a result with more pages than the limit", async () => {
      const { dir, outDir } = await workspace()
      const input = path.join(dir, "in")
      await copyFile(path.join(FIXTURES, "document.docx"), input)
      await expect(
        processOffice({
          toolId: "docx-to-pdf",
          options: {},
          inputs: [{ path: input, name: "document.docx", format: "docx" }],
          outDir,
          limits: { maxBytes: 50 * 1024 ** 2, maxFiles: 5, maxPages: 1 },
          timeoutMs: 120_000,
        }),
      ).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" })
    })

    it("works with relative scratch paths (LibreOffice would otherwise hang)", async () => {
      const { dir, outDir } = await workspace()
      const input = path.join(dir, "in")
      await copyFile(path.join(FIXTURES, "document.docx"), input)
      const relative = (p: string) => path.relative(process.cwd(), p)
      const { outputs } = await processOffice({
        toolId: "docx-to-pdf",
        options: {},
        inputs: [{ path: relative(input), name: "document.docx", format: "docx" }],
        outDir: relative(outDir),
        limits: { maxBytes: 50 * 1024 ** 2, maxFiles: 5 },
        timeoutMs: 30_000,
      })
      expect(outputs[0].name).toBe("document.pdf")
    })

    it("converts several files in one job, keeping names unique", async () => {
      const { outputs } = await convert("docx-to-pdf", [
        fixture("document.docx"),
        fixture("document.docx"),
      ])
      expect(outputs.map((o) => o.name)).toEqual(["document.pdf", "document (2).pdf"])
    })

    describe("hostile documents", () => {
      /** Build an attack document: flat ODT → DOCX/ODT with LibreOffice (hardened, no loading). */
      async function build(fodt: string, format: "docx" | "odt") {
        const { dir } = await workspace()
        const profile = path.join(dir, "profile")
        await mkdir(path.join(profile, "user"), { recursive: true })
        await writeFile(path.join(profile, "user", "registrymodifications.xcu"), HARDENED_PROFILE)
        const source = path.join(dir, "attack.fodt")
        await writeFile(source, fodt)
        execFileSync("soffice", [
          `-env:UserInstallation=${pathToFileURL(profile).href}`,
          "--headless",
          "--norestore",
          "--convert-to",
          format,
          "--outdir",
          dir,
          source,
        ])
        return { path: path.join(dir, `attack.${format}`), name: `attack.${format}`, format, dir }
      }

      it("never includes linked local files or images in the output", async () => {
        const secrets = await workspace()
        const secretDoc = path.join(secrets.dir, "secret.fodt")
        await writeFile(
          secretDoc,
          `<?xml version="1.0" encoding="UTF-8"?><office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.text"><office:body><office:text><text:p>TOPSECRET-SECTION</text:p></office:text></office:body></office:document>`,
        )
        const secretImage = path.join(secrets.dir, "secret.png")
        await sharp({
          create: { width: 40, height: 40, channels: 3, background: "#ff0000" },
        })
          .png()
          .toFile(secretImage)

        const attack = `<?xml version="1.0" encoding="UTF-8"?>
<office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.text">
 <office:body><office:text>
  <text:p>Visible text</text:p>
  <text:section text:name="Linked"><text:section-source xlink:href="${pathToFileURL(secretDoc).href}" xlink:type="simple" xlink:show="embed"/><text:p>cached placeholder</text:p></text:section>
  <text:p><draw:frame draw:name="img" text:anchor-type="as-char" svg:width="2cm" svg:height="2cm"><draw:image xlink:href="${pathToFileURL(secretImage).href}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>
 </office:text></office:body>
</office:document>`
        for (const format of ["odt", "docx"] as const) {
          const document = await build(attack, format)
          const { outputs } = await convert(`${format}-to-pdf`, [document])
          const text = pdfText(outputs[0].path)
          expect(text).toContain("Visible text")
          expect(text).not.toContain("TOPSECRET")
          const images = execFileSync("pdfimages", ["-list", outputs[0].path])
            .toString()
            .trim()
            .split("\n")
            .slice(2)
          expect(images, `${format}: linked image must not be loaded`).toEqual([])
        }
      })

      it("runs every job with macros disabled and links blocked", async () => {
        const { dir } = await convert("docx-to-pdf", [fixture("document.docx")])
        // LibreOffice rewrites the profile on exit; our settings must still be there.
        const xcu = await readFile(
          path.join(dir, "office-0/profile/user/registrymodifications.xcu"),
          "utf8",
        )
        for (const setting of [
          /"DisableMacrosExecution"[^]*?<value>true<\/value>/,
          /"MacroSecurityLevel"[^]*?<value>3<\/value>/,
          /"BlockUntrustedRefererLinks"[^]*?<value>true<\/value>/,
          /"OOXMLRecalcMode"[^]*?<value>1<\/value>/,
        ]) {
          expect(xcu).toMatch(setting)
        }
      })

      it("doesn't run a macro bound to opening the document", async () => {
        const marker = path.join((await workspace()).dir, "MACRO-RAN")
        const document = await build(
          `<?xml version="1.0" encoding="UTF-8"?>
<office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:script="urn:oasis:names:tc:opendocument:xmlns:script:1.0" xmlns:ooo="http://openoffice.org/2004/office" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.text">
 <office:scripts>
  <office:script script:language="ooo:Basic"><ooo:libraries><ooo:library-embedded ooo:name="Standard"><ooo:module ooo:name="Module1"><ooo:source-code>Sub Main
  Open "${marker}" For Output As #1
  Print #1, "ran"
  Close #1
End Sub</ooo:source-code></ooo:module></ooo:library-embedded></ooo:libraries></office:script>
  <office:event-listeners><script:event-listener script:language="ooo:script" script:event-name="dom:load" xlink:href="vnd.sun.star.script:Standard.Module1.Main?language=Basic&amp;location=document"/></office:event-listeners>
 </office:scripts>
 <office:body><office:text><text:p>Macro test</text:p></office:text></office:body>
</office:document>`,
          "odt",
        )
        const { outputs } = await convert("odt-to-pdf", [document])
        expect(pdfText(outputs[0].path)).toContain("Macro test")
        await expect(readFile(marker)).rejects.toThrow()
      })

      it("stops LibreOffice and leaves no process behind on timeout", async () => {
        const slow = createOfficeProcessor()
        await expect(
          convert("pptx-to-pdf", [fixture("slides.pptx")], {}, slow, 2_300),
        ).rejects.toMatchObject({ code: "PROCESSOR_TIMEOUT" })
        await new Promise((r) => setTimeout(r, 500))
        const left = spawnSync("pgrep", ["-f", "filemora-office-.*profile"]).stdout.toString()
        expect(left.trim()).toBe("")
      })

      it("refuses an XLSX renamed to .docx before converting", async () => {
        const { dir } = await workspace()
        const renamed = path.join(dir, "report.docx")
        await copyFile(path.join(FIXTURES, "workbook.xlsx"), renamed)
        await expect(
          convert("docx-to-pdf", [{ path: renamed, name: "report.docx", format: "docx" }]),
        ).rejects.toMatchObject({ code: "INVALID_FILE" })
      })
    })

    describe("through the API", () => {
      async function setup(env: Record<string, string> = {}) {
        const dir = await mkdtemp(path.join(tmpdir(), "filemora-office-api-"))
        const services = await createServices(
          loadConfig({
            APP_ENV: "test",
            LOCAL_STORAGE_DIR: path.join(dir, "storage"),
            WORKER_SCRATCH_DIR: path.join(dir, "scratch"),
            WORKER_ISOLATION: "inline",
            OFFICE_TOOLS_ENABLED: "true",
            ...env,
          }),
        )
        const app = await buildApp(services)
        cleanup.push(async () => {
          await app.close()
          await rm(dir, { recursive: true, force: true })
        })
        const session = await app.inject({ method: "POST", url: "/api/v1/sessions" })
        return { app, services, dir, auth: { authorization: `Bearer ${session.json().token}` } }
      }

      it("converts an uploaded DOCX to PDF, and cleans up its scratch files", async () => {
        const { app, services, dir, auth } = await setup()
        const bytes = await readFile(path.join(FIXTURES, "document.docx"))
        const intent = await app.inject({
          method: "POST",
          url: "/api/v1/uploads",
          headers: auth,
          payload: {
            toolId: "docx-to-pdf",
            name: "Board minutes.docx",
            size: bytes.length,
            idempotencyKey: "office-upload-1",
          },
        })
        expect(intent.statusCode, intent.body).toBe(201)
        const { fileId, uploadUrl, headers } = intent.json()
        const url = new URL(uploadUrl)
        await app.inject({
          method: "PUT",
          url: url.pathname + url.search,
          headers: { ...headers, "content-length": String(bytes.length) },
          payload: bytes,
        })
        await app.inject({
          method: "POST",
          url: `/api/v1/uploads/${fileId}/complete`,
          headers: auth,
        })
        const validate = await services.queue.lease("validate", 60_000)
        await handleValidation(services, validate!)

        const job = await app.inject({
          method: "POST",
          url: "/api/v1/jobs",
          headers: auth,
          payload: {
            toolId: "docx-to-pdf",
            inputFileIds: [fileId],
            idempotencyKey: "office-job-1",
          },
        })
        expect(job.statusCode, job.body).toBe(202)
        const lease = await services.queue.lease("office", 60_000)
        expect(lease).not.toBeNull()
        await handleJob(services, lease!, { processor: processOffice })

        const done = (
          await app.inject({ url: `/api/v1/jobs/${job.json().jobId}`, headers: auth })
        ).json()
        expect(done.status, JSON.stringify(done)).toBe("succeeded")
        expect(done.result.files[0].name).toBe("Board minutes.pdf")
        expect(await readdir(path.join(dir, "scratch"))).toEqual([])
      })

      it("refuses office uploads when the deployment has no office worker", async () => {
        const { app, auth } = await setup({ OFFICE_TOOLS_ENABLED: "false" })
        const res = await app.inject({
          method: "POST",
          url: "/api/v1/uploads",
          headers: auth,
          payload: {
            toolId: "docx-to-pdf",
            name: "a.docx",
            size: 1000,
            idempotencyKey: "k-123456",
          },
        })
        expect(res.statusCode).toBe(403)
        expect(res.json().error.code).toBe("TOOL_DISABLED")
        const tools = (await app.inject({ url: "/api/v1/tools" })).json().tools
        expect(tools.find((t: { toolId: string }) => t.toolId === "docx-to-pdf").enabled).toBe(
          false,
        )
      })
    })
  },
)
