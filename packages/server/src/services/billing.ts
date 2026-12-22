import { AppError, PAID_STATUSES, type BillingInterval, type PlanCode } from "@filemora/shared"
import { toInvoice } from "../billing/stripe"
import type { ProviderSubscription } from "../billing/types"
import { log } from "../logger"
import type { SessionRecord, UserRecord } from "../store/types"
import type { Services } from "./context"
import { requireUser } from "./history"

/** Re-check every paying customer with the provider at least this often. */
export const RECONCILE_EVERY_MS = 6 * 3600 * 1000

function provider(services: Services) {
  if (!services.billing) throw new AppError("BILLING_UNAVAILABLE")
  return services.billing
}

async function currentUser(services: Services, session: SessionRecord) {
  const user = await services.store.getUser(requireUser(session))
  if (!user) throw new AppError("UNAUTHORIZED")
  return user
}

const isPaid = (status: string | undefined) =>
  Boolean(status && (PAID_STATUSES as readonly string[]).includes(status))

const returnUrl = (services: Services, path: string) =>
  `${services.config.WEB_PUBLIC_URL.replace(/\/$/, "")}${path}`

/**
 * Start a checkout with the provider. The redirect back to the site is only a page to land
 * on: the plan changes when the provider's signed webhook (or reconciliation) confirms it.
 */
export async function startCheckout(
  services: Services,
  session: SessionRecord,
  input: { planCode: "pro"; interval: BillingInterval },
) {
  const billing = provider(services)
  const user = await currentUser(services, session)
  if (!user.emailVerifiedAt) throw new AppError("EMAIL_NOT_VERIFIED")
  if (user.plan === "pro" && isPaid(user.billing?.status))
    throw new AppError("CONFLICT", "You're already on Pro. Manage your plan in Settings.")
  const priceId =
    input.interval === "year"
      ? services.config.STRIPE_PRICE_PRO_YEAR
      : services.config.STRIPE_PRICE_PRO_MONTH
  if (!priceId) throw new AppError("BILLING_UNAVAILABLE")

  let customerId = user.billing?.customerId
  if (!customerId) {
    customerId = await billing.createCustomer({ email: user.email, userId: user.id })
    await services.store.updateUser(user.id, {
      billing: { ...user.billing, provider: billing.name, customerId },
      updatedAt: new Date(),
    })
  }
  const minute = Math.floor(Date.now() / 60_000)
  const checkoutUrl = await billing.createCheckout({
    customerId,
    userId: user.id,
    priceId,
    successUrl: returnUrl(services, "/dashboard?checkout=success"),
    cancelUrl: returnUrl(services, "/pricing?checkout=cancelled"),
    // A double click returns the same checkout instead of creating two.
    idempotencyKey: `checkout-${user.id}-${input.interval}-${minute}`,
  })
  log.info("billing.checkout_started", { userId: user.id, interval: input.interval })
  return { checkoutUrl }
}

/** The provider's own page for changing card, plan or cancelling. */
export async function openBillingPortal(services: Services, session: SessionRecord) {
  const billing = provider(services)
  const user = await currentUser(services, session)
  if (!user.billing?.customerId) throw new AppError("CONFLICT", "You don't have a paid plan yet.")
  return {
    url: await billing.createPortal({
      customerId: user.billing.customerId,
      returnUrl: returnUrl(services, "/settings"),
    }),
  }
}

/** The subscription that decides the plan: a paying one first, then the newest. */
function choose(subscriptions: ProviderSubscription[]) {
  return (
    subscriptions.find((s) => isPaid(s.status)) ??
    [...subscriptions].sort(
      (a, b) => (b.currentPeriodEnd?.getTime() ?? 0) - (a.currentPeriodEnd?.getTime() ?? 0),
    )[0] ??
    null
  )
}

/** Set the account's plan from the provider's records (the only source of truth). */
export async function syncCustomer(services: Services, user: UserRecord) {
  const billing = provider(services)
  const customerId = user.billing?.customerId
  if (!customerId) return user
  const subscription = choose(await billing.listSubscriptions(customerId))
  const plan: PlanCode = subscription && isPaid(subscription.status) ? "pro" : "free"
  const updated = await services.store.updateUser(user.id, {
    plan,
    billing: {
      provider: billing.name,
      customerId,
      ...(subscription
        ? {
            subscriptionId: subscription.id,
            status: subscription.status,
            priceId: subscription.priceId,
            currentPeriodEnd: subscription.currentPeriodEnd,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          }
        : {}),
      reconciledAt: new Date(),
    },
    updatedAt: new Date(),
  })
  if (plan !== user.plan) {
    await services.store.insertAudit({
      action: "billing.plan_changed",
      subject: user.id,
      detail: JSON.stringify({ from: user.plan, to: plan, status: subscription?.status }),
      at: new Date(),
    })
    log.info("billing.plan_changed", { userId: user.id, from: user.plan, to: plan })
  }
  return updated ?? user
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined)
const ref = (v: unknown) => str(v) ?? str((v as { id?: unknown } | null)?.id)

/**
 * A provider webhook. The signature and timestamp are verified first; each event ID is
 * processed once (a redelivery of a finished event is acknowledged without work). Event
 * contents are only used to find the account: its plan is re-read from the provider, so
 * out-of-order or stale events can't set a wrong plan.
 */
export async function handleWebhook(
  services: Services,
  rawBody: Buffer,
  headers: Record<string, string | string[] | undefined>,
) {
  const billing = provider(services)
  const event = billing.verifyWebhook(rawBody, headers)
  const eventKey = `${billing.name}:${event.id}`
  const seen = await services.store.claimWebhookEvent(eventKey, event.type, new Date())
  if (seen === "processed") return { duplicate: true }

  const object = event.object
  let user: UserRecord | null = null
  if (event.type === "checkout.session.completed") {
    const metadata = object.metadata as { userId?: unknown } | undefined
    const userId = str(object.client_reference_id) ?? str(metadata?.userId)
    user = userId ? await services.store.getUser(userId) : null
    const customerId = ref(object.customer)
    if (user && customerId && user.billing?.customerId !== customerId) {
      user = await services.store.updateUser(user.id, {
        billing: { ...user.billing, provider: billing.name, customerId },
      })
    }
  } else if (event.type.startsWith("customer.subscription.") || event.type.startsWith("invoice.")) {
    const customerId = ref(object.customer)
    user = customerId ? await services.store.findUserByCustomerId(customerId) : null
  }

  if (user && event.type.startsWith("invoice.") && str(object.id)) {
    const invoice = toInvoice(object)
    await services.store.savePayment({
      id: `${billing.name}:${invoice.id}`,
      userId: user.id,
      provider: billing.name,
      providerPaymentId: invoice.id,
      customerId: invoice.customerId,
      status: invoice.status,
      amountMinor: invoice.amountMinor,
      currency: invoice.currency,
      planCode: "pro",
      periodStart: invoice.periodStart,
      periodEnd: invoice.periodEnd,
      createdAt: new Date(),
    })
  }
  if (user) await syncCustomer(services, user)
  else log.info("billing.webhook_unmatched", { type: event.type })

  await services.store.markWebhookProcessed(eventKey, new Date())
  return { duplicate: false }
}

/** Scheduled: re-check accounts with a provider customer, so a missed webhook self-heals. */
export async function reconcileBilling(services: Services, now = new Date(), limit = 50) {
  if (!services.billing) return { checked: 0, failed: 0 }
  const users = await services.store.listUsersToReconcile(
    new Date(now.getTime() - RECONCILE_EVERY_MS),
    limit,
  )
  let failed = 0
  for (const user of users) {
    try {
      await syncCustomer(services, user)
    } catch (error) {
      failed++
      log.warn("billing.reconcile_failed", { userId: user.id, error: String(error).slice(0, 200) })
    }
  }
  return { checked: users.length, failed }
}

/**
 * Before an account is deleted: cancel its subscriptions now and delete the provider's
 * customer, so no further charge can happen. If that fails, deletion stops (to retry).
 */
export async function cancelBillingForDeletion(services: Services, user: UserRecord) {
  const customerId = user.billing?.customerId
  if (!customerId) return
  if (!services.billing) {
    // Billing was switched off, so the subscription can't be cancelled from here.
    log.error("billing.delete_without_provider", { userId: user.id })
    throw new AppError(
      "BILLING_UNAVAILABLE",
      "Your subscription couldn't be cancelled automatically. Contact support to delete your account.",
    )
  }
  for (const subscription of await services.billing.listSubscriptions(customerId)) {
    if (!["canceled", "incomplete_expired"].includes(subscription.status)) {
      await services.billing.cancelSubscription(subscription.id)
    }
  }
  await services.billing.deleteCustomer(customerId)
}
