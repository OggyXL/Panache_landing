import { AppError, PLANS, type PlanCode } from "@filemora/shared"
import type { SessionRecord } from "../store/types"
import type { Services } from "./context"

export const today = (now = new Date()) => now.toISOString().slice(0, 10)

type Subject = {
  key: string
  plan: PlanCode | "anonymous"
  limits: { jobs: number; bytes: number }
}

/** Whose quota a request counts against: the account (any device) or the anonymous session. */
export async function quotaSubject(services: Services, session: SessionRecord): Promise<Subject> {
  if (session.userId) {
    const user = await services.store.getUser(session.userId)
    if (!user) throw new AppError("UNAUTHORIZED")
    const plan = PLANS[user.plan] ?? PLANS.free
    return {
      key: `user:${user.id}`,
      plan: plan.code,
      limits: { jobs: plan.quota.jobsPerDay, bytes: plan.quota.bytesPerDay },
    }
  }
  return {
    key: session.id,
    plan: "anonymous",
    limits: {
      jobs: services.config.QUOTA_JOBS_PER_DAY,
      bytes: services.config.QUOTA_BYTES_PER_DAY,
    },
  }
}

/**
 * Count usage against the daily quota, atomically: the store adds only if the total stays
 * within the limit, so concurrent requests can never overshoot. Throws QUOTA_EXCEEDED.
 */
export async function consumeQuota(
  services: Services,
  session: SessionRecord,
  add: { jobs: number; bytes: number },
) {
  const subject = await quotaSubject(services, session)
  const totals = await services.store.tryAddUsage(subject.key, today(), add, subject.limits)
  if (!totals) throw new AppError("QUOTA_EXCEEDED")
  return totals
}

/** Give back usage that was counted for something that then didn't happen. */
export async function refundQuota(
  services: Services,
  session: SessionRecord,
  add: { jobs: number; bytes: number },
) {
  const subject = await quotaSubject(services, session)
  await services.store.addUsage(subject.key, today(), { jobs: -add.jobs, bytes: -add.bytes })
}

export async function usageSummary(services: Services, session: SessionRecord) {
  const subject = await quotaSubject(services, session)
  const used = await services.store.getUsage(subject.key, today())
  const reset = new Date(`${today()}T00:00:00.000Z`)
  reset.setUTCDate(reset.getUTCDate() + 1)
  return { plan: subject.plan, limits: subject.limits, used, resetAt: reset.toISOString() }
}
