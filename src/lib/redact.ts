const FILE_NAME =
  /[^\s/\\"'`<>()[\]{}:,;]+\.(?:pdf|png|jpe?g|webp|gif|bmp|tiff?|heic|avif|svg|json|ya?ml|csv|tsv|txt|md|docx?|xlsx?|pptx?|odt|ods|odp|zip|tar|gz|7z|rar)\b/gi
const BLOB_URL = /blob:[^\s"'`)]+/gi
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g
const QUERY = /(https?:\/\/[^\s"'`?#]+)[?#][^\s"'`)]*/gi

/**
 * Remove anything that could identify a visitor's files before an error report or event
 * leaves the browser: file names, blob URLs, e-mail addresses and URL query strings.
 */
export function redact(text: string, maxLength = 2000): string {
  return text
    .replace(BLOB_URL, "[blob]")
    .replace(QUERY, "$1")
    .replace(EMAIL, "[email]")
    .replace(FILE_NAME, "[file]")
    .slice(0, maxLength)
}
