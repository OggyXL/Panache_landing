import { createHash, randomBytes } from "node:crypto"
import { AppError, PLANS } from "@filemora/shared"
import { emails } from "../auth/mailer"
import {
  dummyHash,
  hashPassword,
  needsRehash,
  passwordProblem,
  verifyPassword,
} from "../auth/passwords"
import { hashToken, randomId } from "../ids"
import { log } from "../logger"
import {
  DuplicateError,
  type AuthTokenPurpose,
  type SessionRecord,
  type UserRecord,
} from "../store/types"
import { cancelBillingForDeletion } from "./billing"
import type { Services } from "./context"
import { purgeUserFiles, requireUser } from "./history"
import { usageSummary } from "./quota"
import { createUserSession } from "./sessions"

const TOKEN_TTL: Record<AuthTokenPurpose, number> = {
  "verify-email": 24 * 3600 * 1000,
  "reset-password": 3600 * 1000,
}

/** Failed sign-ins allowed per account per 15 minutes, on top of the per-IP rate limit. */
const LOGIN_FAILURES_PER_WINDOW = 10
const LOGIN_WINDOW_MS = 15 * 60 * 1000

export function requireAccounts(services: Services) {
  if (!services.config.ACCOUNTS_ENABLED) throw new AppError("ACCOUNTS_DISABLED")
}

/** The account as the API shows it. Never the password hash or provider IDs. */
export function userView(user: UserRecord) {
  const billing = user.billing
  return {
    id: user.id,
    email: user.email,
    emailVerified: Boolean(user.emailVerifiedAt),
    plan: user.plan,
    createdAt: user.createdAt.toISOString(),
    preferences: user.preferences,
    billing: {
      ...(billing?.status ? { status: billing.status } : {}),
      ...(billing?.currentPeriodEnd ? { renewsAt: billing.currentPeriodEnd.toISOString() } : {}),
      ...(billing?.cancelAtPeriodEnd !== undefined
        ? { cancelAtPeriodEnd: billing.cancelAtPeriodEnd }
        : {}),
      manageable: Boolean(billing?.customerId),
    },
  }
}

async function issueToken(services: Services, userId: string, purpose: AuthTokenPurpose) {
  // A new link replaces older ones of the same kind.
  await services.store.deleteAuthTokens(userId, purpose)
  const token = randomBytes(32).toString("base64url")
  const now = new Date()
  await services.store.insertAuthToken({
    id: randomId(),
    userId,
    purpose,
    tokenHash: hashToken(token, services.config.SIGNING_SECRET),
    createdAt: now,
    expiresAt: new Date(now.getTime() + TOKEN_TTL[purpose]),
  })
  return token
}

/** Email links carry the token in the fragment, which browsers never send to servers or in Referer. */
const link = (services: Services, page: string, token: string) =>
  `${services.config.WEB_PUBLIC_URL.replace(/\/$/, "")}/${page}#token=${token}`

async function sendVerification(services: Services, user: UserRecord) {
  const token = await issueToken(services, user.id, "verify-email")
  await services.mailer.send({
    to: user.email,
    ...emails.verify(link(services, "verify-email", token)),
  })
}

function checkPassword(password: string, email: string) {
  if (passwordProblem(password, email)) throw new AppError("WEAK_PASSWORD")
}

export async function register(services: Services, input: { email: string; password: string }) {
  requireAccounts(services)
  checkPassword(input.password, input.email)
  const now = new Date()
  const user: UserRecord = {
    id: randomId(),
    email: input.email,
    passwordHash: await hashPassword(input.password),
    plan: "free",
    preferences: { keepHistory: true },
    createdAt: now,
    updatedAt: now,
  }
  try {
    await services.store.insertUser(user)
  } catch (error) {
    if (error instanceof DuplicateError) throw new AppError("EMAIL_TAKEN")
    throw error
  }
  await sendVerification(services, user).catch((error: unknown) =>
    // The account exists either way; the user can ask for the email again.
    log.error("email.verify_failed", { error: String(error).slice(0, 200) }),
  )
  log.info("account.registered", { userId: user.id })
  const { token, session } = await createUserSession(services, user.id)
  return { user: userView(user), token, session }
}

const emailKey = (email: string) =>
  `login:${createHash("sha256").update(email).digest("base64url").slice(0, 22)}`
const loginWindow = (now: Date) =>
  new Date(Math.floor(now.getTime() / LOGIN_WINDOW_MS) * LOGIN_WINDOW_MS).toISOString()

export async function login(services: Services, input: { email: string; password: string }) {
  requireAccounts(services)
  const now = new Date()
  const throttle = await services.store.getUsage(emailKey(input.email), loginWindow(now))
  if (throttle.jobs >= LOGIN_FAILURES_PER_WINDOW) throw new AppError("RATE_LIMITED")

  const user = await services.store.findUserByEmail(input.email)
  // Hash even when there's no account, so response time doesn't reveal which emails exist.
  const ok = await verifyPassword(input.password, user?.passwordHash ?? (await dummyHash()))
  if (!user || !ok) {
    await services.store.addUsage(emailKey(input.email), loginWindow(now), { jobs: 1, bytes: 0 })
    log.info("account.login_failed", {})
    throw new AppError("INVALID_CREDENTIALS")
  }
  if (needsRehash(user.passwordHash)) {
    await services.store.updateUser(user.id, { passwordHash: await hashPassword(input.password) })
  }
  const { token, session } = await createUserSession(services, user.id)
  log.info("account.login", { userId: user.id })
  return { user: userView(user), token, session }
}

export async function logout(services: Services, session: SessionRecord) {
  await services.store.deleteSession(session.id)
}

async function currentUser(services: Services, session: SessionRecord) {
  const user = await services.store.getUser(requireUser(session))
  if (!user) throw new AppError("UNAUTHORIZED")
  return user
}

export async function me(services: Services, session: SessionRecord) {
  const user = await currentUser(services, session)
  return { user: userView(user), usage: await usageSummary(services, session) }
}

export async function verifyEmail(services: Services, token: string) {
  requireAccounts(services)
  const record = await services.store.consumeAuthToken(
    hashToken(token, services.config.SIGNING_SECRET),
    "verify-email",
    new Date(),
  )
  if (!record) throw new AppError("INVALID_TOKEN")
  const user = await services.store.updateUser(record.userId, {
    emailVerifiedAt: new Date(),
    updatedAt: new Date(),
  })
  if (!user) throw new AppError("INVALID_TOKEN")
  log.info("account.email_verified", { userId: user.id })
  return { user: userView(user) }
}

export async function resendVerification(services: Services, session: SessionRecord) {
  const user = await currentUser(services, session)
  if (!user.emailVerifiedAt) await sendVerification(services, user)
}

/** Always succeeds, whether or not the email has an account, so it can't be used to probe. */
export async function requestPasswordReset(services: Services, email: string) {
  requireAccounts(services)
  const user = await services.store.findUserByEmail(email)
  if (!user) return
  const token = await issueToken(services, user.id, "reset-password")
  await services.mailer
    .send({ to: user.email, ...emails.reset(link(services, "reset-password", token)) })
    .catch((error: unknown) =>
      log.error("email.reset_failed", { error: String(error).slice(0, 200) }),
    )
}

export async function resetPassword(
  services: Services,
  input: { token: string; password: string },
) {
  requireAccounts(services)
  const record = await services.store.consumeAuthToken(
    hashToken(input.token, services.config.SIGNING_SECRET),
    "reset-password",
    new Date(),
  )
  if (!record) throw new AppError("INVALID_TOKEN")
  const user = await services.store.getUser(record.userId)
  if (!user) throw new AppError("INVALID_TOKEN")
  checkPassword(input.password, user.email)
  await services.store.updateUser(user.id, {
    passwordHash: await hashPassword(input.password),
    // The reset link proved control of the inbox.
    emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
    updatedAt: new Date(),
  })
  await services.store.deleteAuthTokens(user.id, "reset-password")
  const signedOut = await services.store.deleteUserSessions(user.id)
  await services.mailer.send({ to: user.email, ...emails.passwordChanged() }).catch(() => {})
  log.info("account.password_reset", { userId: user.id, sessionsRevoked: signedOut })
}

export async function changePassword(
  services: Services,
  session: SessionRecord,
  input: { currentPassword: string; newPassword: string },
) {
  const user = await currentUser(services, session)
  if (!(await verifyPassword(input.currentPassword, user.passwordHash)))
    throw new AppError("INVALID_CREDENTIALS", "Your current password isn't right.")
  checkPassword(input.newPassword, user.email)
  await services.store.updateUser(user.id, {
    passwordHash: await hashPassword(input.newPassword),
    updatedAt: new Date(),
  })
  // Other devices are signed out; this one stays signed in.
  await services.store.deleteUserSessions(user.id, session.id)
  await services.store.deleteAuthTokens(user.id, "reset-password")
  await services.mailer.send({ to: user.email, ...emails.passwordChanged() }).catch(() => {})
  log.info("account.password_changed", { userId: user.id })
}

export async function updatePreferences(
  services: Services,
  session: SessionRecord,
  preferences: { keepHistory: boolean },
) {
  const user = await currentUser(services, session)
  const updated = await services.store.updateUser(user.id, {
    preferences: { ...user.preferences, ...preferences },
    updatedAt: new Date(),
  })
  // Turning history off also removes what was kept.
  if (!preferences.keepHistory) await services.store.deleteHistory(user.id)
  return { user: userView(updated!) }
}

/**
 * Delete the account and everything linked to it: subscription (cancelled at the provider
 * first, so billing can't continue), stored files, jobs, history, sessions, tokens and the
 * account itself. Payment records are kept for accounting, linked only to the deleted ID.
 */
export async function deleteAccount(services: Services, session: SessionRecord, password: string) {
  const user = await currentUser(services, session)
  if (!(await verifyPassword(password, user.passwordHash)))
    throw new AppError("INVALID_CREDENTIALS", "Your password isn't right.")

  await cancelBillingForDeletion(services, user)
  const purged = await purgeUserFiles(services, user.id)
  const jobs = await services.store.deleteUserJobs(user.id)
  const history = await services.store.deleteHistory(user.id)
  await services.store.deleteAuthTokens(user.id)
  await services.store.deleteUserSessions(user.id)
  await services.store.deleteUser(user.id)
  await services.store.insertAudit({
    action: "account.deleted",
    subject: createHash("sha256").update(user.id).digest("hex").slice(0, 16),
    detail: JSON.stringify({ files: purged.filesDeleted, jobs, history }),
    at: new Date(),
  })
  await services.mailer.send({ to: user.email, ...emails.deleted() }).catch(() => {})
  log.info("account.deleted", { files: purged.filesDeleted, jobs, history })
  return { deleted: true }
}

/** The public plan catalog, with whether each paid plan can be bought right now. */
export function planCatalog(services: Services) {
  const { config, billing } = services
  return {
    plans: Object.values(PLANS).map((plan) => {
      const intervals = plan.paid
        ? ([
            ...(config.STRIPE_PRICE_PRO_MONTH ? ["month"] : []),
            ...(config.STRIPE_PRICE_PRO_YEAR ? ["year"] : []),
          ] as ("month" | "year")[])
        : []
      return {
        code: plan.code,
        name: plan.name,
        paid: plan.paid,
        available: plan.paid ? Boolean(billing) && intervals.length > 0 : config.ACCOUNTS_ENABLED,
        intervals,
        quota: plan.quota,
        historyDays: plan.historyDays,
        features: plan.features,
      }
    }),
  }
}
