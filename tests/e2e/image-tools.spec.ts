import { readFile } from "node:fs/promises"
import { unzipSync } from "fflate"
import { expect, test, type Page } from "@playwright/test"
import { readImageSize } from "../../src/lib/images/dimensions"

type ImageType = "image/png" | "image/jpeg"

/** Draw a test image in the browser and return its bytes. Half of a PNG is transparent. */
async function makeImage(
  page: Page,
  width: number,
  height: number,
  type: ImageType,
  noise = false,
) {
  const bytes = await page.evaluate(
    async ({ width, height, type, noise }) => {
      const canvas = new OffscreenCanvas(width, height)
      const ctx = canvas.getContext("2d")!
      if (noise) {
        const data = ctx.createImageData(width, height)
        for (let i = 0; i < data.data.length; i++) data.data[i] = (i * 2654435761) % 256
        ctx.putImageData(data, 0, 0)
      } else {
        ctx.fillStyle = "#5b52df"
        ctx.fillRect(0, 0, width / 2, height)
      }
      const blob = await canvas.convertToBlob({ type, quality: 1 })
      return Array.from(new Uint8Array(await blob.arrayBuffer()))
    },
    { width, height, type, noise },
  )
  return Buffer.from(bytes)
}

/** Insert an EXIF block with the given orientation after the JPEG start marker. */
function withExifOrientation(jpeg: Buffer, orientation: number) {
  const tiff = Buffer.from([
    0x4d,
    0x4d,
    0x00,
    0x2a,
    0x00,
    0x00,
    0x00,
    0x08, // big-endian TIFF header, IFD at 8
    0x00,
    0x01, // one entry
    0x01,
    0x12,
    0x00,
    0x03,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    orientation,
    0x00,
    0x00, // Orientation
    0x00,
    0x00,
    0x00,
    0x00, // no next IFD
  ])
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "binary"), tiff])
  const app1 = Buffer.concat([
    Buffer.from([0xff, 0xe1]),
    Buffer.from([(payload.length + 2) >> 8, (payload.length + 2) & 0xff]),
    payload,
  ])
  return Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)])
}

async function openTool(page: Page, url: string) {
  await page.goto(url)
  await expect(page.getByTestId("dropzone")).toHaveAttribute("data-ready", "true")
}

async function downloadBytes(page: Page, name: string | RegExp) {
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name }).click()
  const file = await download
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) }
}

function sizeOf(bytes: Buffer, format: "png" | "jpeg" | "webp") {
  return readImageSize(new Uint8Array(bytes), format)
}

test("convert: PNG with transparency to JPEG, metadata-free", async ({ page }) => {
  await openTool(page, "/tools/image/convert-image")
  const png = await makeImage(page, 120, 80, "image/png")
  await page
    .getByTestId("file-input")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png })
  await expect(page.locator(".file-queue")).toContainText("PNG")
  await expect(page.getByLabel("Background for transparent areas")).toBeVisible()
  await page.getByRole("button", { name: "Convert images" }).click()

  const { name, bytes } = await downloadBytes(page, "Download logo.jpg")
  expect(name).toBe("logo.jpg")
  expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff])
  expect(sizeOf(bytes, "jpeg")).toEqual({ width: 120, height: 80 })
  expect(bytes.includes(Buffer.from("Exif"))).toBe(false)
})

test("convert: photos are turned upright using EXIF orientation", async ({ page }) => {
  await openTool(page, "/tools/image/convert-image")
  const jpeg = withExifOrientation(await makeImage(page, 40, 20, "image/jpeg"), 6)
  await page
    .getByTestId("file-input")
    .setInputFiles({ name: "phone.jpg", mimeType: "image/jpeg", buffer: jpeg })
  await page.getByLabel("Convert to").selectOption("png")
  await expect(page.getByLabel(/Quality/)).toBeHidden()
  await page.getByRole("button", { name: "Convert images" }).click()
  const { bytes } = await downloadBytes(page, "Download phone.png")
  expect(sizeOf(bytes, "png")).toEqual({ width: 20, height: 40 })
})

test("resize: several images keep proportions and download as one ZIP", async ({ page }) => {
  await openTool(page, "/tools/image/resize-image")
  const a = await makeImage(page, 400, 200, "image/png")
  const b = await makeImage(page, 300, 300, "image/png")
  await page.getByTestId("file-input").setInputFiles([
    { name: "wide.png", mimeType: "image/png", buffer: a },
    { name: "square.png", mimeType: "image/png", buffer: b },
  ])
  await page.getByLabel("Width (px)").fill("100")
  await page.getByRole("button", { name: "Resize images" }).click()
  await expect(page.locator(".result-list")).toContainText("wide-100x50.png")
  await expect(page.locator(".result-list")).toContainText("square-100x100.png")

  const { name, bytes } = await downloadBytes(page, "Download all (ZIP)")
  expect(name).toBe("resize-image.zip")
  const files = unzipSync(new Uint8Array(bytes))
  expect(Object.keys(files).sort()).toEqual(["square-100x100.png", "wide-100x50.png"])
  expect(readImageSize(files["wide-100x50.png"], "png")).toEqual({ width: 100, height: 50 })
})

test("crop and rotate: exact values, keyboard nudging and a quarter turn", async ({ page }) => {
  await openTool(page, "/tools/image/crop-rotate-image")
  const png = await makeImage(page, 200, 100, "image/png")
  await page
    .getByTestId("file-input")
    .setInputFiles({ name: "scan.png", mimeType: "image/png", buffer: png })
  const box = page.getByTestId("crop-box")
  await expect(box).toBeVisible()

  await page.getByLabel("Crop width (px)").fill("80")
  await page.getByLabel("Crop height (px)").fill("40")
  await box.focus()
  await page.keyboard.press("ArrowRight")
  await expect(page.getByLabel("Crop from left (px)")).toHaveValue("2")
  await page.keyboard.press("Shift+ArrowDown")
  await expect(page.getByLabel("Crop height (px)")).toHaveValue("42")

  await page.getByLabel("Rotate", { exact: true }).selectOption("90")
  await page.getByRole("button", { name: "Save image" }).click()
  const { name, bytes } = await downloadBytes(page, "Download scan-edited.png")
  expect(name).toBe("scan-edited.png")
  expect(sizeOf(bytes, "png")).toEqual({ width: 42, height: 80 })
})

test("compress: shows how much smaller the image got", async ({ page }) => {
  await openTool(page, "/tools/image/compress-image")
  const jpeg = await makeImage(page, 600, 400, "image/jpeg", true)
  await page
    .getByTestId("file-input")
    .setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: jpeg })
  await page.getByLabel(/Quality/).fill("0.5")
  await page.getByRole("button", { name: "Compress images" }).click()
  await expect(page.locator(".result-list")).toContainText(/\d+% smaller/)
  const { bytes } = await downloadBytes(page, "Download photo-compressed.jpg")
  expect(bytes.length).toBeLessThan(jpeg.length)
})

test("oversized and damaged images are refused with a clear reason", async ({ page }) => {
  await openTool(page, "/tools/image/convert-image")
  // A PNG header claiming 10,000 × 10,000 pixels: refused before any decoding.
  const huge = Buffer.alloc(64)
  huge.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  huge.writeUInt32BE(10_000, 16)
  huge.writeUInt32BE(10_000, 20)
  const broken = Buffer.from(huge)
  broken.writeUInt32BE(100, 16)
  broken.writeUInt32BE(100, 20)

  await page.getByTestId("file-input").setInputFiles([
    { name: "huge.png", mimeType: "image/png", buffer: huge },
    { name: "broken.png", mimeType: "image/png", buffer: broken },
  ])
  await page.getByRole("button", { name: "Convert images" }).click()
  const errors = page.locator(".error-summary")
  await expect(errors).toContainText(
    "huge.png: The image is 10000 × 10000 pixels, more than the 50 megapixel limit.",
  )
  await expect(errors).toContainText("broken.png: The image couldn't be opened. It may be damaged.")
})
