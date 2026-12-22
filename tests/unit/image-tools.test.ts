import { unzipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { readImageSize } from "@/lib/images/dimensions"
import { makeZip, uniqueNames } from "@/lib/files/zip"
import { planCompress } from "@/tools/compress-image/process"
import { compressImageOptions } from "@/tools/compress-image/schema"
import { planConvert } from "@/tools/convert-image/process"
import { convertImageOptions } from "@/tools/convert-image/schema"
import { clampCrop, planCropRotate } from "@/tools/crop-rotate-image/process"
import { cropRotateImageOptions } from "@/tools/crop-rotate-image/schema"
import { planImageTool } from "@/tools/image/runner"
import { planResize, resizeTarget } from "@/tools/resize-image/process"
import { resizeImageOptions } from "@/tools/resize-image/schema"

const MAX = 50_000_000
const photo = { width: 4000, height: 3000 }

function pngHeader(width: number, height: number) {
  const b = new Uint8Array(33)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  new DataView(b.buffer).setUint32(16, width)
  new DataView(b.buffer).setUint32(20, height)
  return b
}

function jpegHeader(width: number, height: number, exifBytes = 0) {
  const app1 = exifBytes
    ? [
        0xff,
        0xe1,
        ((exifBytes + 2) >> 8) & 0xff,
        (exifBytes + 2) & 0xff,
        ...new Array(exifBytes).fill(0),
      ]
    : []
  const sof = [
    0xff,
    0xc0,
    0,
    17,
    8,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    3,
    ...new Array(9).fill(0),
  ]
  return new Uint8Array([0xff, 0xd8, ...app1, ...sof, 0xff, 0xda])
}

function webpHeader(chunk: "VP8 " | "VP8L" | "VP8X", width: number, height: number) {
  const b = new Uint8Array(40)
  b.set(
    [..."RIFF"].map((c) => c.charCodeAt(0)),
    0,
  )
  b.set(
    [..."WEBP"].map((c) => c.charCodeAt(0)),
    8,
  )
  b.set(
    [...chunk].map((c) => c.charCodeAt(0)),
    12,
  )
  const v = new DataView(b.buffer)
  if (chunk === "VP8 ") {
    v.setUint16(26, width, true)
    v.setUint16(28, height, true)
  } else if (chunk === "VP8L") {
    b[20] = 0x2f
    v.setUint32(21, (width - 1) | ((height - 1) << 14), true)
  } else {
    b[24] = (width - 1) & 0xff
    b[25] = ((width - 1) >> 8) & 0xff
    b[26] = ((width - 1) >> 16) & 0xff
    b[27] = (height - 1) & 0xff
    b[28] = ((height - 1) >> 8) & 0xff
    b[29] = ((height - 1) >> 16) & 0xff
  }
  return b
}

describe("readImageSize", () => {
  it("reads PNG, JPEG and all three WebP variants without decoding", () => {
    expect(readImageSize(pngHeader(1920, 1080), "png")).toEqual({ width: 1920, height: 1080 })
    expect(readImageSize(jpegHeader(640, 480), "jpeg")).toEqual({ width: 640, height: 480 })
    expect(readImageSize(webpHeader("VP8 ", 300, 200), "webp")).toEqual({ width: 300, height: 200 })
    expect(readImageSize(webpHeader("VP8L", 300, 200), "webp")).toEqual({ width: 300, height: 200 })
    expect(readImageSize(webpHeader("VP8X", 20000, 15000), "webp")).toEqual({
      width: 20000,
      height: 15000,
    })
  })

  it("skips JPEG metadata before the frame header", () => {
    expect(readImageSize(jpegHeader(8000, 6000, 30000), "jpeg")).toEqual({
      width: 8000,
      height: 6000,
    })
  })

  it("returns null for truncated or garbled headers", () => {
    expect(readImageSize(pngHeader(10, 10).subarray(0, 20), "png")).toBeNull()
    expect(readImageSize(new Uint8Array([0xff, 0xd8, 0x00, 0x00]), "jpeg")).toBeNull()
    expect(readImageSize(pngHeader(0, 10), "png")).toBeNull()
  })
})

describe("resize", () => {
  const opts = (o: object) => resizeImageOptions.parse(o)

  it("keeps proportions from one side, or fits inside both", () => {
    expect(resizeTarget(opts({ width: 800 }), photo)).toEqual({ width: 800, height: 600 })
    expect(resizeTarget(opts({ height: 300 }), photo)).toEqual({ width: 400, height: 300 })
    expect(resizeTarget(opts({ width: 1000, height: 1000 }), photo)).toEqual({
      width: 1000,
      height: 750,
    })
  })

  it("stretches when proportions are off, and scales by percentage", () => {
    expect(resizeTarget(opts({ width: 100, height: 100, keepAspect: false }), photo)).toEqual({
      width: 100,
      height: 100,
    })
    expect(resizeTarget(opts({ width: 100, keepAspect: false }), photo)).toEqual({
      width: 100,
      height: 3000,
    })
    expect(resizeTarget(opts({ mode: "percent", percent: 25 }), photo)).toEqual({
      width: 1000,
      height: 750,
    })
  })

  it("never goes below one pixel", () => {
    expect(resizeTarget(opts({ width: 1 }), { width: 4000, height: 10 })).toEqual({
      width: 1,
      height: 1,
    })
  })

  it("needs a size, and refuses results over the pixel cap", () => {
    expect(planResize(opts({}), photo, "jpeg", MAX)).toEqual({
      ok: false,
      error: "Enter a width, a height, or both.",
    })
    const big = planResize(opts({ mode: "percent", percent: 400 }), photo, "jpeg", MAX)
    expect(big.ok).toBe(false)
  })

  it("keeps the input format unless asked, and names the file by size", () => {
    const result = planResize(opts({ width: 800 }), photo, "png", MAX)
    expect(result).toMatchObject({
      ok: true,
      plan: { format: "png", background: null, suffix: "-800x600" },
    })
  })
})

describe("convert", () => {
  it("fills transparency only for JPEG", () => {
    const jpeg = planConvert(
      convertImageOptions.parse({ format: "jpeg", background: "#000000" }),
      photo,
    )
    expect(jpeg).toMatchObject({ ok: true, plan: { format: "jpeg", background: "#000000" } })
    const webp = planConvert(convertImageOptions.parse({ format: "webp" }), photo)
    expect(webp).toMatchObject({ ok: true, plan: { format: "webp", background: null } })
  })
})

describe("crop and rotate", () => {
  const opts = (o: object) => cropRotateImageOptions.parse(o)

  it("uses the whole image when no crop is set, and keeps the crop inside the image", () => {
    expect(clampCrop(opts({}), photo)).toEqual({ x: 0, y: 0, width: 4000, height: 3000 })
    expect(
      clampCrop(opts({ cropX: 3900, cropY: 10, cropWidth: 500, cropHeight: 100 }), photo),
    ).toEqual({
      x: 3900,
      y: 10,
      width: 100,
      height: 100,
    })
  })

  it("swaps width and height for quarter turns", () => {
    const plan = planCropRotate(
      opts({ cropWidth: 400, cropHeight: 100, rotate: "90" }),
      photo,
      "png",
    )
    expect(plan).toMatchObject({ ok: true, plan: { width: 100, height: 400, rotate: 90 } })
    const half = planCropRotate(
      opts({ cropWidth: 400, cropHeight: 100, rotate: "180" }),
      photo,
      "png",
    )
    expect(half).toMatchObject({ ok: true, plan: { width: 400, height: 100 } })
  })
})

describe("compress", () => {
  it("only ever shrinks", () => {
    const opts = (o: object) => compressImageOptions.parse(o)
    expect(planCompress(opts({ maxSide: 1000 }), photo, "jpeg")).toMatchObject({
      ok: true,
      plan: { width: 1000, height: 750, quality: 0.75 },
    })
    expect(planCompress(opts({ maxSide: 9000 }), photo, "jpeg")).toMatchObject({
      plan: { width: 4000, height: 3000 },
    })
  })
})

describe("planImageTool", () => {
  it("validates options and rejects unknown tools", () => {
    expect(planImageTool("resize-image", { width: -5 }, photo, "jpeg", MAX).ok).toBe(false)
    expect(planImageTool("nope", {}, photo, "jpeg", MAX).ok).toBe(false)
    expect(planImageTool("convert-image", {}, photo, "png", MAX)).toMatchObject({
      ok: true,
      plan: { format: "jpeg" },
    })
  })
})

describe("ZIP", () => {
  it("makes duplicate names unique", () => {
    expect(uniqueNames(["a.jpg", "b.jpg", "A.jpg", "a.jpg", "a (2).jpg"])).toEqual([
      "a.jpg",
      "b.jpg",
      "A (2).jpg",
      "a (3).jpg",
      "a (2) (2).jpg",
    ])
  })

  it("stores files that unzip unchanged", () => {
    const data = new Uint8Array([1, 2, 3, 250])
    const zip = makeZip([
      { name: "x.png", data },
      { name: "x.png", data: new Uint8Array([9]) },
    ])
    const files = unzipSync(zip)
    expect(Object.keys(files)).toEqual(["x.png", "x (2).png"])
    expect(files["x.png"]).toEqual(data)
  })
})
