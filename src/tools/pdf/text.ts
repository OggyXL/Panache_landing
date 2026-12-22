import type { PDFFont } from "pdf-lib"

/**
 * The built-in PDF fonts only cover Western European characters (WinAnsi). Returns the
 * first character that can't be drawn, or null if all can.
 */
export function unsupportedCharacter(font: PDFFont, text: string): string | null {
  for (const ch of text) {
    try {
      font.encodeText(ch)
    } catch {
      return ch
    }
  }
  return null
}
