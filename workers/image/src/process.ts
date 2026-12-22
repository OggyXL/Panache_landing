import path from "node:path"
import sharp, { type Sharp } from "sharp"
import { AppError } from "@filemora/shared"
import type { Processor } from "@filemora/server"
import { replaceExtension } from "../../../src/lib/files/filename"
import { planCompress } from "../../../src/tools/compress-image/process"
import { planConvert } from "../../../src/tools/convert-image/process"
import { planCropRotate } from "../../../src/tools/crop-rotate-image/process"
import type { ImageFormat, PlanResult, RenderPlan } from "../../../src/tools/image/plan"
import { planResize } from "../../../src/tools/resize-image/process"

export type ServerFormat = ImageFormat | "avif" | "tiff"

const MIME: Record<ServerFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  tiff: "image/tiff",
}
const EXTENSION: Record<ServerFormat, string> = {
  jpeg: ".jpg",
  png: ".png",
  webp: ".webp",
  avif: ".avif",
  tiff: ".tiff",
}

sharp.cache(false)
sharp.concurrency(1)

/**
 * Plan with the browser's planners (same geometry, same names), then swap in AVIF/TIFF, which
 * only the server can write. Planners only know JPEG/PNG/WebP, so they get "same" for those.
 */
export function planServer(
  toolId: string,
  options: Record<string, unknown>,
  size: { width: number; height: number },
  input: ImageFormat,
  maxPixels: number,
): { ok: true; plan: RenderPlan; format: ServerFormat } | { ok: false; error: string } {
  const requested = options.format as string | undefined
  const serverOnly = requested === "avif" || requested === "tiff"
  const browserOptions = serverOnly
    ? { ...options, format: toolId === "convert-image" ? "png" : "same" }
    : options

  let planned: PlanResult
  switch (toolId) {
    case "convert-image":
      planned = planConvert(browserOptions as never, size)
      break
    case "resize-image":
      planned = planResize(browserOptions as never, size, input, maxPixels)
      break
    case "crop-rotate-image":
      planned = planCropRotate(browserOptions as never, size, input)
      break
    case "compress-image":
      planned = planCompress(browserOptions as never, size, input)
      break
    default:
      return { ok: false, error: `Unknown tool: ${toolId}` }
  }
  if (!planned.ok) return planned
  return {
    ok: true,
    plan: planned.plan,
    format: serverOnly ? (requested as ServerFormat) : planned.plan.format,
  }
}

async function step(image: Sharp, apply: (s: Sharp) => Sharp): Promise<Sharp> {
  const { data, info } = await apply(image).raw().toBuffer({ resolveWithObject: true })
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
}

function encode(image: Sharp, format: ServerFormat, quality: number): Sharp {
  const q = Math.round(quality * 100)
  switch (format) {
    case "jpeg":
      return image.jpeg({ quality: q, mozjpeg: true })
    case "png":
      return image.png({ compressionLevel: 9 })
    case "webp":
      return image.webp({ quality: q })
    case "avif":
      return image.avif({ quality: Math.max(1, q - 10) })
    case "tiff":
      return image.tiff({ compression: "lzw" })
  }
}

/** Image jobs on the server with Sharp: large images, AVIF and TIFF output. */
export const processImage: Processor = async ({ toolId, options, inputs, outDir, limits }) => {
  const maxPixels = limits.maxPixels ?? 268_000_000
  const outputs = []

  for (const [i, input] of inputs.entries()) {
    const open = () =>
      sharp(input.path, { limitInputPixels: maxPixels, failOn: "error", sequentialRead: true })

    // Read the header first: refuse oversized images before decoding them.
    let meta
    try {
      meta = await open().metadata()
    } catch {
      throw new AppError("INVALID_FILE", `${input.name} couldn't be read. It may be damaged.`)
    }
    if (!meta.width || !meta.height) throw new AppError("INVALID_FILE")
    if (meta.width * meta.height > maxPixels) {
      throw new AppError(
        "LIMIT_EXCEEDED",
        `${input.name} is ${meta.width} × ${meta.height} pixels, more than this tool allows.`,
      )
    }
    if (meta.format !== "jpeg" && meta.format !== "png" && meta.format !== "webp")
      throw new AppError("UNSUPPORTED_FORMAT")

    // EXIF orientations 5–8 swap width and height.
    const turned = (meta.orientation ?? 1) >= 5
    const size = turned
      ? { width: meta.height, height: meta.width }
      : { width: meta.width, height: meta.height }
    const planned = planServer(toolId, options, size, meta.format, maxPixels)
    if (!planned.ok) throw new AppError("VALIDATION_FAILED", planned.error)
    const { plan, format } = planned

    let image: Sharp
    try {
      image = await step(open(), (s) => s.rotate()) // upright, metadata dropped
      const { crop } = plan
      if (crop.x || crop.y || crop.width !== size.width || crop.height !== size.height) {
        image = await step(image, (s) =>
          s.extract({ left: crop.x, top: crop.y, width: crop.width, height: crop.height }),
        )
      }
      if (plan.flipH || plan.flipV)
        image = await step(image, (s) => (plan.flipH ? s.flop() : s).flip(plan.flipV))
      if (plan.rotate) image = await step(image, (s) => s.rotate(plan.rotate))
      image = image.resize(plan.width, plan.height, { fit: "fill", kernel: "lanczos3" })
      if (format === "jpeg") image = image.flatten({ background: plan.background ?? "#ffffff" })
    } catch (error) {
      if (/pixel limit/i.test(String(error))) throw new AppError("LIMIT_EXCEEDED")
      throw new AppError("INVALID_FILE", `${input.name} couldn't be processed. It may be damaged.`)
    }

    const name = replaceExtension(
      `${replaceExtension(input.name, "").replace(/\.$/, "")}${plan.suffix}.x`,
      EXTENSION[format],
    )
    const target = path.join(outDir, `${i}${EXTENSION[format]}`)
    await encode(image, format, plan.quality).toFile(target)

    // Reopen the result: it must be the promised format and size.
    const check = await sharp(target)
      .metadata()
      .catch(() => null)
    const expected = format === "tiff" ? "tiff" : format === "avif" ? "heif" : format
    if (
      !check ||
      check.format !== expected ||
      check.width !== plan.width ||
      check.height !== plan.height
    ) {
      throw new AppError("OUTPUT_INVALID")
    }
    outputs.push({ path: target, name, format, contentType: MIME[format] })
  }
  return { outputs }
}
