import { AppError } from "@filemora/shared"
import type { Services } from "./context"

export const today = (now = new Date()) => now.toISOString().slice(0, 10)

/** Check, then count, a session's daily usage. Throws QUOTA_EXCEEDED when it would go over. */
export async function consumeQuota(
  services: Services,
  sessionId: string,
  add: { jobs: number; bytes: number },
) {
  const { QUOTA_JOBS_PER_DAY, QUOTA_BYTES_PER_DAY } = services.config
  const day = today()
  const used = await services.store.getUsage(sessionId, day)
  if (used.jobs + add.jobs > QUOTA_JOBS_PER_DAY || used.bytes + add.bytes > QUOTA_BYTES_PER_DAY) {
    throw new AppError("QUOTA_EXCEEDED")
  }
  // Atomic increment; a concurrent request can overshoot by at most one request.
  return services.store.addUsage(sessionId, day, add)
}

export async function usageSummary(services: Services, sessionId: string) {
  const used = await services.store.getUsage(sessionId, today())
  const reset = new Date(`${today()}T00:00:00.000Z`)
  reset.setUTCDate(reset.getUTCDate() + 1)
  return {
    limits: {
      jobs: services.config.QUOTA_JOBS_PER_DAY,
      bytes: services.config.QUOTA_BYTES_PER_DAY,
    },
    used,
    resetAt: reset.toISOString(),
  }
}
