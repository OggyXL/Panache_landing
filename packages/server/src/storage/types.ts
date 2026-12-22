import type { Readable } from "node:stream"

export type SignedRequest = { url: string; headers: Record<string, string> }

/**
 * Private object storage. Browsers upload and download directly with short-lived signed URLs;
 * the API never proxies large file bytes (except the local development driver).
 */
export interface ObjectStorage {
  ping(): Promise<boolean>
  /** Signed PUT for exactly `size` bytes. */
  createUploadUrl(
    key: string,
    size: number,
    contentType: string,
    expiresSeconds: number,
  ): Promise<SignedRequest>
  /** Signed GET that downloads with the given file name. */
  createDownloadUrl(
    key: string,
    fileName: string,
    contentType: string,
    expiresSeconds: number,
  ): Promise<string>
  head(key: string): Promise<{ size: number } | null>
  readRange(key: string, start: number, endInclusive: number): Promise<Uint8Array>
  stream(key: string): Promise<Readable>
  downloadToFile(key: string, path: string): Promise<void>
  uploadFromFile(key: string, path: string, contentType: string): Promise<void>
  delete(key: string): Promise<void>
  /** Keys under a prefix last modified before `before`, for the orphan reconciler. */
  listOlderThan(prefix: string, before: Date, limit: number): Promise<string[]>
}

/** `Content-Disposition` with a safe ASCII fallback and the UTF-8 name (RFC 6266). */
export function contentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_")
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
}
