import { PDFDocument, StandardFonts } from "pdf-lib"
import { expect, test, type Page } from "@playwright/test"

/** Collect Content Security Policy violations reported by the browser on this page. */
function watchCsp(page: Page) {
  const violations: string[] = []
  page.on("console", (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) violations.push(message.text())
  })
  return violations
}

async function openTool(page: Page, url: string) {
  await page.goto(url)
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
}

test("pages send a Content Security Policy and other security headers", async ({ request }) => {
  const headers = (await request.get("/tools/pdf/merge-pdf")).headers()
  expect(headers["content-security-policy"]).toContain("default-src 'self'")
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'")
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin")
  expect(headers["permissions-policy"]).toContain("camera=()")
})

test("the tools work under the CSP: workers, PDF.js rendering and blob previews", async ({
  page,
}) => {
  const violations = watchCsp(page)

  await openTool(page, "/tools/data/json-formatter")
  await page.getByLabel("JSON input").fill('{"a":1}')
  await page.getByRole("button", { name: "Format JSON" }).click()
  await expect(page.getByTestId("text-output")).not.toHaveValue("")

  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  doc.addPage([300, 300]).drawText("Hello", { x: 20, y: 200, size: 20, font })
  const pdf = { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) }

  await openTool(page, "/tools/pdf/organize-pdf")
  await page.getByTestId("file-input").setInputFiles(pdf)
  await expect(page.getByTestId("page-card").locator("img")).toHaveCount(1)

  await openTool(page, "/tools/image/crop-rotate-image")
  const png = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(20, 20)
    canvas.getContext("2d")!.fillRect(0, 0, 10, 10)
    return Array.from(new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer()))
  })
  await page
    .getByTestId("file-input")
    .setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from(png) })
  await expect(page.locator(".crop-frame img")).toBeVisible()

  expect(violations).toEqual([])
})

test("pages without PDF tools don't load PDF code", async ({ page }) => {
  const scripts: string[] = []
  page.on("response", async (response) => {
    if (response.request().resourceType() === "script")
      scripts.push(await response.text().catch(() => ""))
  })
  await openTool(page, "/tools/data/json-formatter")
  await page.waitForLoadState("networkidle")
  const all = scripts.join("\n")
  expect(all.length).toBeGreaterThan(0)
  // Markers from pdf-lib and PDF.js.
  expect(all).not.toContain("PDFDocument")
  expect(all).not.toContain("GlobalWorkerOptions")
})

test("the error report endpoint accepts small valid reports only", async ({ request }) => {
  const ok = await request.post("/api/client-errors", {
    data: { message: "Failed on secret.pdf", path: "/tools/pdf/merge-pdf", source: "window" },
  })
  expect(ok.status()).toBe(204)
  const invalid = await request.post("/api/client-errors", { data: { message: 1 } })
  expect(invalid.status()).toBe(400)
  const withQuery = await request.post("/api/client-errors", {
    data: { message: "x", path: "/tools?file=a.pdf", source: "window" },
  })
  expect(withQuery.status()).toBe(400)
  const huge = await request.post("/api/client-errors", {
    data: { message: "x".repeat(20_000), path: "/", source: "window" },
  })
  expect(huge.status()).toBe(413)
})
