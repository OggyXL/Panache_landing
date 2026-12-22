import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto"

/**
 * Password hashing with scrypt (built into Node, no native dependency). Parameters follow the
 * OWASP Password Storage Cheat Sheet (N=2^15, r=8, p=3: 32 MiB per hash) and are stored with
 * each hash, so they can be raised later and old hashes still verify.
 */
const PARAMS = { N: 2 ** 15, r: 8, p: 3 }
const KEY_LENGTH = 64

function derive(password: string, salt: Buffer, params: typeof PARAMS) {
  const options: ScryptOptions = { ...params, maxmem: 128 * params.N * params.r * 2 }
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, options, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(password, salt, PARAMS)
  const { N, r, p } = PARAMS
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64url")}$${key.toString("base64url")}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, N, r, p, salt, hash] = stored.split("$")
  if (scheme !== "scrypt" || !salt || !hash) return false
  const expected = Buffer.from(hash, "base64url")
  const key = await derive(password, Buffer.from(salt, "base64url"), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  })
  return key.length === expected.length && timingSafeEqual(key, expected)
}

/** True when a stored hash uses weaker parameters than today's, so it should be re-hashed. */
export function needsRehash(stored: string): boolean {
  const [, N, r, p] = stored.split("$")
  return Number(N) < PARAMS.N || Number(r) < PARAMS.r || Number(p) < PARAMS.p
}

/** A real hash of a random password: verifying against it costs the same as a real account. */
let dummy: Promise<string> | null = null
export function dummyHash(): Promise<string> {
  dummy ??= hashPassword(randomBytes(16).toString("hex"))
  return dummy
}

/**
 * The most common passwords (from public breach corpora). Length is the main rule; this only
 * stops the worst choices. A breached-password API check can be added later.
 */
const COMMON = new Set([
  "1234567890",
  "12345678910",
  "0123456789",
  "1q2w3e4r5t",
  "qwertyuiop",
  "1qaz2wsx3edc",
  "password12",
  "password123",
  "password1234",
  "passw0rd123",
  "iloveyou123",
  "qwerty12345",
  "qwerty123456",
  "abc1234567",
  "aaaaaaaaaa",
  "letmein123",
  "welcome123",
  "football123",
  "baseball123",
  "princess123",
  "sunshine123",
  "starwars123",
  "dragon1234",
  "monkey1234",
  "changeme123",
  "administrator",
  "trustno1234",
  "filemora123",
])

/** NIST SP 800-63B: length over complexity rules; reject common and context-specific choices. */
export function passwordProblem(password: string, email: string): string | null {
  if (password.length < 10) return "too-short"
  if (password.length > 200) return "too-long"
  const lower = password.toLowerCase()
  if (COMMON.has(lower)) return "common"
  if (new Set(lower).size < 4) return "repetitive"
  const local = email.split("@")[0]
  if (local.length >= 4 && lower.includes(local)) return "contains-email"
  return null
}
