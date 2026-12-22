/**
 * Plan catalog (docs/file-platform/04-data-model.md, `subscriptionPlans`). Kept in code and
 * versioned with it: a plan's limits change only through a reviewed change. Prices are not
 * here: they live with the payment provider, and the checkout uses its price IDs.
 *
 * Anonymous use keeps working; its daily limits come from the API's QUOTA_* settings.
 */
export const PLAN_CODES = ["free", "pro"] as const
export type PlanCode = (typeof PLAN_CODES)[number]

export type Plan = {
  code: PlanCode
  name: string
  paid: boolean
  /** Server processing per account per UTC day. Browser tools are never limited. */
  quota: { jobsPerDay: number; bytesPerDay: number }
  /** How long processing history (metadata only) is kept. */
  historyDays: number
  features: string[]
}

const GB = 1024 ** 3

export const PLANS: Record<PlanCode, Plan> = {
  free: {
    code: "free",
    name: "Free account",
    paid: false,
    quota: { jobsPerDay: 100, bytesPerDay: 5 * GB },
    historyDays: 30,
    features: [
      "Every browser tool, unlimited",
      "100 large-file jobs a day, up to 5 GB",
      "30 days of processing history",
    ],
  },
  pro: {
    code: "pro",
    name: "Pro",
    paid: true,
    quota: { jobsPerDay: 1000, bytesPerDay: 50 * GB },
    historyDays: 365,
    features: [
      "Everything in the free account",
      "1,000 large-file jobs a day, up to 50 GB",
      "A year of processing history",
      "Priority support",
    ],
  },
}

export const BILLING_INTERVALS = ["month", "year"] as const
export type BillingInterval = (typeof BILLING_INTERVALS)[number]

/**
 * Provider subscription statuses that keep a paid plan. `past_due` keeps it while the
 * provider retries the payment; anything else falls back to the free plan.
 */
export const PAID_STATUSES = ["active", "trialing", "past_due"] as const
