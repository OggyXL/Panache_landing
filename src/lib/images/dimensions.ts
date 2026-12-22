/** Bytes to read from the start of an image to find its size. JPEG metadata can come first. */
export const IMAGE_HEADER_BYTES = 2 * 1024 * 1024

export type Size = { width: number; height: number }

function u16be(b: Uint8Array, i: number) {
  return (b[i] << 8) | b[i + 1]
}
function u16le(b: Uint8Array, i: number) {
  return b[i] | (b[i + 1] << 8)
}
function u24le(b: Uint8Array, i: number) {
  return b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)
}
function u32be(b: Uint8Array, i: number) {
  return ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3])
}

function pngSize(b: Uint8Array): Size | null {
  // Signature (8) + IHDR length (4) + "IHDR" (4) + width (4) + height (4)
  if (b.length < 24 || String.fromCharCode(...b.subarray(12, 16)) !== "IHDR") return null
  return { width: u32be(b, 16), height: u32be(b, 20) }
}

function jpegSize(b: Uint8Array): Size | null {
  let i = 2
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null
    const marker = b[i + 1]
    if (marker === 0xff) {
      i++ // fill byte
      continue
    }
    // Standalone markers without a length.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2
      continue
    }
    const length = u16be(b, i + 2)
    // SOF0–SOF15, except DHT (C4), JPG (C8) and DAC (CC), hold the frame size.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: u16be(b, i + 5), width: u16be(b, i + 7) }
    }
    if (marker === 0xda || marker === 0xd9) return null // image data before any size
    i += 2 + length
  }
  return null
}

function webpSize(b: Uint8Array): Size | null {
  if (b.length < 30) return null
  const chunk = String.fromCharCode(...b.subarray(12, 16))
  if (chunk === "VP8 ") {
    return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff }
  }
  if (chunk === "VP8L") {
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
  }
  if (chunk === "VP8X") {
    return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 }
  }
  return null
}

/**
 * Read an image's pixel size from its header without decoding it, so oversized images can
 * be refused before they use any memory. Returns null if the header can't be read.
 */
export function readImageSize(bytes: Uint8Array, format: "jpeg" | "png" | "webp"): Size | null {
  const size =
    format === "png" ? pngSize(bytes) : format === "jpeg" ? jpegSize(bytes) : webpSize(bytes)
  return size && size.width > 0 && size.height > 0 ? size : null
}
