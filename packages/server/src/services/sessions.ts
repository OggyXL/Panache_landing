import { randomBytes } from "node:crypto"
import { AppError, RETENTION } from "@filemora/shared"
import { hashToken, randomId } from "../ids"
import type { SessionRecord } from "../store/types"
import type { Services } from "./context"

/** Cookie that carries an account session. HttpOnly, so page scripts can never read it. */
export const SESSION_COOKIE = "fm_session"

const newToken = () => randomBytes(32).toString("base64url")

/** Anonymous session: a random bearer token, stored only as a keyed hash. */
export async function createSession(services: Services) {
  const token = newToken()
  const now = new Date()
  const session: SessionRecord = {
    id: randomId(),
    tokenHash: hashToken(token, services.config.SIGNING_SECRET),
    createdAt: now,
    expiresAt: new Date(now.getTime() + RETENTION.sessionMs),
  }
  await services.store.insertSession(session)
  return { token, expiresAt: session.expiresAt.toISOString() }
}

/** Account session, sent to the browser only as an HttpOnly cookie. */
export async function createUserSession(services: Services, userId: string) {
  const token = newToken()
  const now = new Date()
  const session: SessionRecord = {
    id: randomId(),
    tokenHash: hashToken(token, services.config.SIGNING_SECRET),
    userId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + services.config.ACCOUNT_SESSION_DAYS * 24 * 3600 * 1000),
  }
  await services.store.insertSession(session)
  return { token, session }
}

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/

/** The account-session token from a Cookie header, if any. */
export function sessionCookie(header: string | undefined): string | undefined {
  for (const part of header?.split(";") ?? []) {
    const [name, ...value] = part.trim().split("=")
    if (name === SESSION_COOKIE) {
      const token = value.join("=")
      return TOKEN.test(token) ? token : undefined
    }
  }
  return undefined
}

async function resolve(services: Services, token: string | undefined) {
  if (!token || !TOKEN.test(token)) return null
  const session = await services.store.findSessionByTokenHash(
    hashToken(token, services.config.SIGNING_SECRET),
  )
  if (!session || session.expiresAt <= new Date()) return null
  return session
}

/**
 * Resolve the caller: "Authorization: Bearer <token>" (anonymous sessions) or the account
 * cookie. Throws UNAUTHORIZED when neither is a live session.
 */
export async function authenticate(
  services: Services,
  authorization: string | undefined,
  cookie?: string,
): Promise<SessionRecord> {
  const bearer = authorization?.match(/^Bearer (\S+)$/)?.[1]
  const session = bearer
    ? await resolve(services, bearer)
    : await resolve(services, sessionCookie(cookie))
  if (!session) throw new AppError("UNAUTHORIZED")
  return session
}

/** Ownership: account records belong to the account on every device; anonymous ones to the session. */
export function owns(session: SessionRecord, record: { sessionId: string; userId?: string }) {
  if (session.userId) return record.userId === session.userId
  return !record.userId && record.sessionId === session.id
}
