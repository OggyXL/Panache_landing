import type { Size } from "@/lib/images/dimensions"

export type ImageFormat = "jpeg" | "png" | "webp"
export const IMAGE_MIME: Record<ImageFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
}
export const IMAGE_EXTENSION: Record<ImageFormat, string> = {
  jpeg: ".jpg",
  png: ".png",
  webp: ".webp",
}

/** Everything the renderer needs: one crop, one turn, one scale, one encode. */
export type RenderPlan = {
  /** Area of the (orientation-corrected) source to use. */
  crop: { x: number; y: number; width: number; height: number }
  rotate: 0 | 90 | 180 | 270
  flipH: boolean
  flipV: boolean
  /** Final output size, after rotation. */
  width: number
  height: number
  format: ImageFormat
  /** 0–1, for JPEG and WebP. */
  quality: number
  /** Fill behind transparent pixels; required for JPEG, which has no transparency. */
  background: string | null
  /** Added to the file name, e.g. "-800x600". */
  suffix: string
}

export type PlanResult = { ok: true; plan: RenderPlan } | { ok: false; error: string }

export function fullCrop(size: Size): RenderPlan["crop"] {
  return { x: 0, y: 0, width: size.width, height: size.height }
}

/** Size after turning by 90 or 270 degrees swaps width and height. */
export function rotatedSize(size: Size, rotate: RenderPlan["rotate"]): Size {
  return rotate === 90 || rotate === 270 ? { width: size.height, height: size.width } : size
}

export function resolveFormat(choice: "same" | ImageFormat, input: ImageFormat): ImageFormat {
  return choice === "same" ? input : choice
}

/** JPEG can't store transparency: give it a background, and only JPEG. */
export function backgroundFor(format: ImageFormat, color: string): string | null {
  return format === "jpeg" ? color : null
}

/** Refuse outputs larger than the tool's pixel cap (enlarging can exceed it). */
export function checkOutputPixels(size: Size, maxPixels: number): string | null {
  if (size.width * size.height <= maxPixels) return null
  return `The result would be ${size.width} × ${size.height} pixels, more than the ${Math.round(maxPixels / 1_000_000)} megapixel limit. Choose a smaller size.`
}
