import { randomBytes } from "node:crypto"
import { AppError, RETENTION } from "@filemora/shared"
import { hashToken, randomId } from "../ids"
import type { SessionRecord } from "../store/types"
import type { Services } from "./context"

/** Anonymous session: a random bearer token, stored only as a keyed hash. */
export async function createSession(services: Services) {
  const token = randomBytes(32).toString("base64url")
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

/** Resolve "Authorization: Bearer <token>" to a live session, or throw UNAUTHORIZED. */
export async function authenticate(
  services: Services,
  header: string | undefined,
): Promise<SessionRecord> {
  const token = header?.match(/^Bearer ([A-Za-z0-9_-]{20,100})$/)?.[1]
  if (!token) throw new AppError("UNAUTHORIZED")
  const session = await services.store.findSessionByTokenHash(
    hashToken(token, services.config.SIGNING_SECRET),
  )
  if (!session || session.expiresAt <= new Date()) throw new AppError("UNAUTHORIZED")
  return session
}
