import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { copyFile, mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { PDFDocument } from "pdf-lib"
import { AppError } from "@filemora/shared"
import type { Processor, ProcessorInput } from "@filemora/server"
import { safeFilename } from "../../../src/lib/files/filename"
import { uniqueNames } from "../../../src/lib/files/zip"
import { spreadsheetToCsvOptions } from "../../../src/tools/office/schema"
import { checkOfficePackage, type OfficeFormat } from "./package"

/**
 * Office conversion with LibreOffice (headless). Every job gets:
 * - its own fresh LibreOffice profile, with macros disabled, linked files and images blocked,
 *   links never updated and formulas never recalculated (so nothing a document references
 *   is fetched, and cached values are used);
 * - its own process group, killed on timeout;
 * - an address-space limit (prlimit) when available.
 * The worker container adds the rest: no network, read-only root, unprivileged user.
 */

/** registrymodifications.xcu for each job's profile. Verified by tests/server/office.test.ts. */
export const HARDENED_PROFILE = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="BlockUntrustedRefererLinks" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="RemovePersonalInfoOnSaving" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>1</value></prop></item>
<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="ODFRecalcMode" oor:op="fuse"><value>1</value></prop></item>
<item oor:path="/org.openoffice.Office.Calc/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>1</value></prop></item>
<item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Misc"><prop oor:name="UseOpenCL" oor:op="fuse"><value>false</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Misc"><prop oor:name="FirstRun" oor:op="fuse"><value>false</value></prop></item>
</oor:items>
`

const OFFICE_FORMATS: OfficeFormat[] = ["docx", "xlsx", "pptx", "odt", "ods", "odp"]

/** What each tool converts to. */
const TARGETS: Record<string, "pdf" | "csv"> = {
  "docx-to-pdf": "pdf",
  "odt-to-pdf": "pdf",
  "pptx-to-pdf": "pdf",
  "odp-to-pdf": "pdf",
  "xlsx-to-pdf": "pdf",
  "ods-to-pdf": "pdf",
  "xlsx-to-csv": "csv",
  "ods-to-csv": "csv",
}

const DELIMITERS = { comma: 44, semicolon: 59, tab: 9 } as const

export type OfficeOptions = {
  /** The LibreOffice binary. */
  binary?: string
  /** Address-space limit for LibreOffice, in MB. */
  memoryMb?: number
}

/** LibreOffice process groups still running, so they can be stopped if the worker exits. */
const running = new Set<number>()
let exitHookInstalled = false
function killGroup(pid: number) {
  try {
    process.kill(-pid, "SIGKILL")
  } catch {
    // Already gone.
  }
}
function installExitHook() {
  if (exitHookInstalled) return
  exitHookInstalled = true
  // A worker that stops (deploy, crash, SIGTERM) must not leave LibreOffice running behind it.
  process.on("exit", () => running.forEach(killGroup))
}

const hasPrlimit = () => existsSync("/usr/bin/prlimit") || existsSync("/bin/prlimit")

/** Run LibreOffice once; resolves when it exits, rejects on timeout (after killing it). */
function runLibreOffice(
  args: string[],
  {
    binary,
    memoryMb,
    timeoutMs,
    cwd,
  }: Required<OfficeOptions> & { timeoutMs: number; cwd: string },
) {
  const command = memoryMb > 0 && hasPrlimit() ? "prlimit" : binary
  const commandArgs =
    command === "prlimit" ? [`--as=${memoryMb * 1024 * 1024}`, binary, ...args] : args
  return new Promise<{ code: number | null; output: string }>((resolve, reject) => {
    const child = spawn(command, commandArgs, {
      cwd,
      // Its own process group, so a timeout kills soffice.bin and anything it started.
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        PATH: process.env.PATH ?? "/usr/bin:/bin",
        HOME: cwd,
        TMPDIR: cwd,
        LANG: "C.UTF-8",
        // No display, no Java, no OpenCL: nothing that isn't needed to convert.
        SAL_USE_VCLPLUGIN: "svp",
        // Only what LibreOffice needs: no secrets from the worker's environment.
      } as Record<string, string> as unknown as NodeJS.ProcessEnv,
    })
    let output = ""
    const collect = (chunk: Buffer) => {
      if (output.length < 4000) output += chunk.toString()
    }
    child.stdout.on("data", collect)
    child.stderr.on("data", collect)
    installExitHook()
    if (child.pid) running.add(child.pid)
    const kill = () => {
      if (!child.pid) return
      killGroup(child.pid)
      running.delete(child.pid)
    }
    const timer = setTimeout(() => {
      kill()
      reject(new AppError("PROCESSOR_TIMEOUT"))
    }, timeoutMs)
    child.on("error", () => {
      clearTimeout(timer)
      reject(new AppError("PROCESSOR_FAILED", "The document converter isn't available."))
    })
    child.on("close", (code) => {
      clearTimeout(timer)
      kill() // Make sure no helper process outlives the job.
      resolve({ code, output })
    })
  })
}

async function checkPdf(file: string, maxPages: number) {
  let pages: number
  try {
    const pdf = await PDFDocument.load(await readFile(file), { updateMetadata: false })
    pages = pdf.getPageCount()
  } catch {
    throw new AppError("OUTPUT_INVALID")
  }
  if (pages < 1) throw new AppError("OUTPUT_INVALID")
  // A small spreadsheet can print to thousands of pages: refuse results past the limit.
  if (pages > maxPages)
    throw new AppError(
      "LIMIT_EXCEEDED",
      `The PDF would have ${pages.toLocaleString("en")} pages; the limit is ${maxPages.toLocaleString("en")}. Set a print area, or convert to CSV instead.`,
    )
}

async function checkCsv(file: string) {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(await readFile(file))
  } catch {
    throw new AppError("OUTPUT_INVALID")
  }
}

/** Create a processor bound to a LibreOffice binary and memory limit. */
export function createOfficeProcessor(options: OfficeOptions = {}): Processor {
  const binary = options.binary ?? process.env.LIBREOFFICE_PATH ?? "soffice"
  const memoryMb = options.memoryMb ?? Number(process.env.JOB_MEMORY_MB ?? 1536)

  return async (input: ProcessorInput) => {
    const target = TARGETS[input.toolId]
    if (!target) throw new AppError("VALIDATION_FAILED")
    const csv = target === "csv" ? spreadsheetToCsvOptions.parse(input.options) : null
    const deadline = Date.now() + (input.timeoutMs ?? 5 * 60 * 1000) - 2000
    // Absolute paths only: LibreOffice runs in the job's folder, and with a relative path it
    // can't find the file and waits instead of exiting.
    const work = path.resolve(path.dirname(input.outDir))
    const outDir = path.resolve(input.outDir)
    const stem = (name: string) => name.replace(/\.[^.]+$/, "") || "document"
    const outputs: Awaited<ReturnType<Processor>>["outputs"] = []

    for (const [index, file] of input.inputs.entries()) {
      const format = file.format as OfficeFormat
      if (!OFFICE_FORMATS.includes(format)) throw new AppError("UNSUPPORTED_FORMAT")
      checkOfficePackage(new Uint8Array(await readFile(path.resolve(file.path))), format)

      // A fresh profile and folders per file. The source gets a fixed, safe name: LibreOffice
      // names its output after it, and it must never see the user's file name.
      const jobDir = path.join(work, `office-${index}`)
      const profile = path.join(jobDir, "profile")
      const converted = path.join(jobDir, "out")
      await mkdir(path.join(profile, "user"), { recursive: true })
      await mkdir(converted)
      await writeFile(path.join(profile, "user", "registrymodifications.xcu"), HARDENED_PROFILE)
      const source = path.join(jobDir, `document.${format}`)
      await copyFile(path.resolve(file.path), source)

      const filter =
        target === "pdf"
          ? "pdf"
          : `csv:Text - txt - csv (StarCalc):${DELIMITERS[csv!.delimiter]},34,76,1,,0,false,false,true,false,false,${csv!.sheets === "all" ? -1 : 1}`
      const timeoutMs = deadline - Date.now()
      if (timeoutMs <= 0) throw new AppError("PROCESSOR_TIMEOUT")
      const { code } = await runLibreOffice(
        [
          `-env:UserInstallation=${pathToFileURL(profile).href}`,
          "--headless",
          "--invisible",
          "--norestore",
          "--nologo",
          "--nodefault",
          "--nolockcheck",
          "--nofirststartwizard",
          "--convert-to",
          filter,
          "--outdir",
          converted,
          source,
        ],
        { binary, memoryMb, timeoutMs, cwd: jobDir },
      )

      const produced = (await readdir(converted)).sort()
      if (code !== 0 || produced.length === 0) throw new AppError("INVALID_FILE")

      for (const name of produced) {
        const from = path.join(converted, name)
        if (target === "pdf") {
          await checkPdf(from, input.limits.maxPages ?? 2000)
        } else {
          await checkCsv(from)
        }
        // "document-Sheet name.csv" → "<original name>-Sheet name.csv"
        const sheet = target === "csv" && name.startsWith("document-") ? name.slice(9, -4) : ""
        const outName = safeFilename(
          `${stem(file.name)}${sheet && csv!.sheets === "all" ? `-${sheet}` : ""}.${target}`,
        )
        const to = path.join(outDir, `${index}-${outputs.length}.${target}`)
        await rename(from, to)
        outputs.push({
          path: to,
          name: outName,
          format: target,
          contentType: target === "pdf" ? "application/pdf" : "text/csv",
        })
      }
    }
    // Names stay unique across files ("report.pdf", "report (2).pdf").
    const finalNames = uniqueNames(outputs.map((o) => o.name))
    return { outputs: outputs.map((o, i) => ({ ...o, name: finalNames[i] })) }
  }
}

export const processOffice = createOfficeProcessor()
