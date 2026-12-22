/// <reference lib="webworker" />
import { sniffFormat } from "@/lib/files/detect"
import { IMAGE_HEADER_BYTES, readImageSize } from "@/lib/images/dimensions"
import type { ImageFormat } from "@/tools/image/plan"
import { UnsupportedEncodingError, renderImage } from "@/tools/image/render"
import type { ImageJob, ImageResult } from "@/tools/image/result"
import { planImageTool } from "@/tools/image/runner"

const FORMAT_LABEL: Record<ImageFormat, string> = { jpeg: "JPEG", png: "PNG", webp: "WebP" }

async function process({ toolId, file, options, maxPixels }: ImageJob): Promise<ImageResult> {
  const head = new Uint8Array(await file.slice(0, IMAGE_HEADER_BYTES).arrayBuffer())
  const format = sniffFormat(head)
  if (format !== "jpeg" && format !== "png" && format !== "webp") {
    return { ok: false, error: "This isn't a JPEG, PNG or WebP image." }
  }

  // Check the size from the header first, so a huge image is refused before decoding.
  const declared = readImageSize(head, format)
  if (!declared)
    return { ok: false, error: "The image size couldn't be read. The file may be damaged." }
  if (declared.width * declared.height > maxPixels) {
    return {
      ok: false,
      error: `The image is ${declared.width} × ${declared.height} pixels, more than the ${Math.round(maxPixels / 1_000_000)} megapixel limit.`,
    }
  }

  let bitmap: ImageBitmap
  try {
    // Apply the EXIF orientation, so photos come out the right way up.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch {
    return { ok: false, error: "The image couldn't be opened. It may be damaged." }
  }

  try {
    const planned = planImageTool(
      toolId,
      options,
      { width: bitmap.width, height: bitmap.height },
      format,
      maxPixels,
    )
    if (!planned.ok) return planned
    const blob = await renderImage(bitmap, planned.plan)
    const { width, height, format: output, suffix } = planned.plan
    return { ok: true, blob, width, height, format: output, suffix }
  } catch (error) {
    if (error instanceof UnsupportedEncodingError) {
      const label = FORMAT_LABEL[error.message as ImageFormat] ?? error.message
      return {
        ok: false,
        error: `This browser can't save ${label} images. Choose another format, or try Chrome, Edge or Firefox.`,
      }
    }
    return {
      ok: false,
      error: "The image is too large for this browser to process. Try a smaller size.",
    }
  } finally {
    bitmap.close()
  }
}

self.onmessage = async (event: MessageEvent<ImageJob & { id: number }>) => {
  const { id, ...job } = event.data
  self.postMessage({ id, result: await process(job) })
}
