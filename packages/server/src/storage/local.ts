import { createReadStream, createWriteStream } from "node:fs"
import { copyFile, mkdir, open, readdir, rm, stat } from "node:fs/promises"
import path from "node:path"
import type { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import { safeEqual, sign } from "../ids"
import type { ObjectStorage, SignedRequest } from "./types"

/**
 * Development storage on the local disk. Signed URLs point at the API's
 * /api/v1/local-storage route, which checks the signature, expiry and (for uploads) size.
 */
export class LocalStorage implements ObjectStorage {
  constructor(
    private readonly root: string,
    private readonly apiBaseUrl: string,
    private readonly secret: string,
  ) {}

  private pathFor(key: string): string {
    const resolved = path.resolve(this.root, key)
    if (!resolved.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Invalid key")
    return resolved
  }

  private signed(op: "put" | "get", key: string, expires: number, extra: Record<string, string>) {
    const params = new URLSearchParams({ op, exp: String(expires), ...extra })
    const signature = sign(`${op}\n${key}\n${params.toString()}`, this.secret)
    params.set("sig", signature)
    return `${this.apiBaseUrl}/api/v1/local-storage/${key}?${params.toString()}`
  }

  /** Check a signed local-storage URL. Returns the signed parameters or null. */
  verify(
    op: "put" | "get",
    key: string,
    query: Record<string, string>,
  ): Record<string, string> | null {
    const { sig, ...rest } = query
    if (!sig || rest.op !== op || Number(rest.exp) < Date.now() / 1000) return null
    const params = new URLSearchParams(rest)
    const expected = sign(`${op}\n${key}\n${params.toString()}`, this.secret)
    return safeEqual(sig, expected) ? rest : null
  }

  async ping() {
    await mkdir(this.root, { recursive: true })
    return true
  }

  async createUploadUrl(
    key: string,
    size: number,
    contentType: string,
    expiresSeconds: number,
  ): Promise<SignedRequest> {
    const exp = Math.floor(Date.now() / 1000) + expiresSeconds
    return {
      url: this.signed("put", key, exp, { size: String(size) }),
      headers: { "Content-Type": contentType },
    }
  }

  async createDownloadUrl(
    key: string,
    fileName: string,
    contentType: string,
    expiresSeconds: number,
  ) {
    const exp = Math.floor(Date.now() / 1000) + expiresSeconds
    return this.signed("get", key, exp, { name: fileName, type: contentType })
  }

  async head(key: string) {
    try {
      return { size: (await stat(this.pathFor(key))).size }
    } catch {
      return null
    }
  }

  async readRange(key: string, start: number, end: number) {
    const handle = await open(this.pathFor(key), "r")
    try {
      const buffer = Buffer.alloc(end - start + 1)
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, start)
      return new Uint8Array(buffer.subarray(0, bytesRead))
    } finally {
      await handle.close()
    }
  }

  async stream(key: string): Promise<Readable> {
    return createReadStream(this.pathFor(key))
  }

  /** Write an upload body, stopping if it exceeds `maxBytes`. */
  async writeStream(key: string, body: Readable, maxBytes: number) {
    const target = this.pathFor(key)
    await mkdir(path.dirname(target), { recursive: true })
    let written = 0
    body.on("data", (chunk: Buffer) => {
      written += chunk.length
      if (written > maxBytes) body.destroy(new Error("Upload larger than declared"))
    })
    try {
      await pipeline(body, createWriteStream(target))
    } catch (error) {
      await rm(target, { force: true })
      throw error
    }
    return written
  }

  async downloadToFile(key: string, target: string) {
    await copyFile(this.pathFor(key), target)
  }

  async uploadFromFile(key: string, source: string) {
    const target = this.pathFor(key)
    await mkdir(path.dirname(target), { recursive: true })
    await copyFile(source, target)
  }

  async delete(key: string) {
    await rm(this.pathFor(key), { force: true })
  }

  async listOlderThan(prefix: string, before: Date, limit: number) {
    const base = this.pathFor(prefix.replace(/\/$/, "") + "/x").slice(0, -2)
    const keys: string[] = []
    const walk = async (dir: string) => {
      let entries
      try {
        entries = await readdir(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const entry of entries) {
        if (keys.length >= limit) return
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) await walk(full)
        else if ((await stat(full)).mtime < before)
          keys.push(path.relative(this.root, full).split(path.sep).join("/"))
      }
    }
    await walk(base)
    return keys
  }
}
