import { connect } from "node:net"
import type { Readable } from "node:stream"

export type ScanResult = { clean: true } | { clean: false; signature: string }

export interface MalwareScanner {
  readonly name: string
  ping(): Promise<boolean>
  scan(body: Readable): Promise<ScanResult>
}

/** No scanning. Development only; refused in staging/production unless explicitly allowed. */
export class NoScanner implements MalwareScanner {
  readonly name = "none"
  async ping() {
    return true
  }
  async scan(body: Readable): Promise<ScanResult> {
    body.resume()
    return { clean: true }
  }
}

/**
 * ClamAV over clamd's TCP INSTREAM protocol: chunks are sent as <length><bytes>, ended by a
 * zero-length chunk. The answer is "stream: OK" or "stream: <signature> FOUND".
 */
export class ClamAvScanner implements MalwareScanner {
  readonly name = "clamav"
  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly timeoutMs = 120_000,
  ) {}

  private command(write: (socket: import("node:net").Socket) => Promise<void>): Promise<string> {
    return new Promise((resolve, reject) => {
      const socket = connect(this.port, this.host)
      const chunks: Buffer[] = []
      socket.setTimeout(this.timeoutMs, () => socket.destroy(new Error("clamd timed out")))
      socket.on("data", (chunk) => chunks.push(chunk))
      socket.on("error", reject)
      socket.on("end", () =>
        resolve(Buffer.concat(chunks).toString("utf8").replace(/\0/g, "").trim()),
      )
      socket.on("connect", () => {
        write(socket).catch((error) => socket.destroy(error))
      })
    })
  }

  async ping() {
    try {
      return (await this.command(async (s) => void s.end("zPING\0"))) === "PONG"
    } catch {
      return false
    }
  }

  async scan(body: Readable): Promise<ScanResult> {
    const reply = await this.command(async (socket) => {
      socket.write("zINSTREAM\0")
      for await (const chunk of body as AsyncIterable<Buffer>) {
        const size = Buffer.alloc(4)
        size.writeUInt32BE(chunk.length)
        if (!socket.write(Buffer.concat([size, chunk]))) {
          await new Promise((r) => socket.once("drain", r))
        }
      }
      socket.end(Buffer.alloc(4))
    })
    if (/: OK$/.test(reply)) return { clean: true }
    const found = /: (.+) FOUND$/.exec(reply)
    if (found) return { clean: false, signature: found[1] }
    throw new Error(`Unexpected clamd reply: ${reply.slice(0, 100)}`)
  }
}
