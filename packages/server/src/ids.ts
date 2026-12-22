import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

/** Unguessable ID (192 bits). Random IDs are not authorization: ownership is always checked. */
export function randomId(): string {
  return randomBytes(24).toString("base64url")
}

/** Session tokens are stored only as keyed hashes. */
export function hashToken(token: string, secret: string): string {
  return createHmac("sha256", secret).update(token).digest("base64url")
}

export function sign(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url")
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function sha256(data: Uint8Array): string {
  return createHash("sha256").update(data).digest("hex")
}

/** Storage keys are server-generated and never contain user input. */
export function objectKey(kind: "input" | "output", sessionId: string, fileId: string): string {
  const session = createHash("sha256").update(sessionId).digest("hex").slice(0, 16)
  return `${kind}/${session}/${fileId}`
}
