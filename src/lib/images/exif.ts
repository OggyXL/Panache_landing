/**
 * EXIF orientation (1–8) of a JPEG, or 1 when there is none. Used where an image is placed
 * without being decoded (images into a PDF), so photos still come out upright.
 */
export function jpegOrientation(bytes: Uint8Array): number {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1
  let i = 2
  while (i + 4 < bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1]
    const length = (bytes[i + 2] << 8) | bytes[i + 3]
    if (marker === 0xda) break
    if (marker === 0xe1 && String.fromCharCode(...bytes.subarray(i + 4, i + 8)) === "Exif") {
      const tiff = i + 10
      const little = bytes[tiff] === 0x49
      const u16 = (at: number) =>
        little ? bytes[at] | (bytes[at + 1] << 8) : (bytes[at] << 8) | bytes[at + 1]
      const u32 = (at: number) =>
        little
          ? (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0
          : ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0
      const ifd = tiff + u32(tiff + 4)
      const count = u16(ifd)
      for (let e = 0; e < count; e++) {
        const entry = ifd + 2 + e * 12
        if (entry + 12 > bytes.length) break
        if (u16(entry) === 0x0112) {
          const value = u16(entry + 8)
          return value >= 1 && value <= 8 ? value : 1
        }
      }
      return 1
    }
    i += 2 + length
  }
  return 1
}

/** Clockwise turn needed to show the image upright. Mirrored orientations are not flipped. */
export function orientationTurn(orientation: number): 0 | 90 | 180 | 270 {
  if (orientation === 3 || orientation === 4) return 180
  if (orientation === 6 || orientation === 5) return 90
  if (orientation === 8 || orientation === 7) return 270
  return 0
}
