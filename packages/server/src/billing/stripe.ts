import { createHmac, timingSafeEqual } from "node:crypto"
import { AppError } from "@filemora/shared"
import type { BillingProvider, ProviderEvent, ProviderInvoice, ProviderSubscription } from "./types"

/** Signed webhooks older than this are refused (replay protection), as Stripe recommends. */
const TOLERANCE_SECONDS = 300

type Json = Record<string, unknown>
const str = (v: unknown) => (typeof v === "string" ? v : undefined)
const num = (v: unknown) => (typeof v === "number" ? v : undefined)
const date = (seconds: unknown) =>
  typeof seconds === "number" ? new Date(seconds * 1000) : undefined
/** An expandable field: an ID string or an object with one. */
const ref = (v: unknown) => str(v) ?? str((v as Json | null)?.id)

/** Form-encode nested params the way Stripe's API expects (a[b][0][c]=...). */
function encode(params: Json, prefix = "", out = new URLSearchParams()) {
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    const name = prefix ? `${prefix}[${key}]` : key
    if (value !== null && typeof value === "object") encode(value as Json, name, out)
    else out.append(name, String(value))
  }
  return out
}

export function toSubscription(s: Json): ProviderSubscription {
  const item = ((s.items as Json | undefined)?.data as Json[] | undefined)?.[0]
  return {
    id: str(s.id)!,
    customerId: ref(s.customer)!,
    status: str(s.status) ?? "unknown",
    priceId: ref(item?.price),
    // Newer API versions report the period on each item.
    currentPeriodEnd: date(s.current_period_end ?? item?.current_period_end),
    cancelAtPeriodEnd: s.cancel_at_period_end === true,
    userId: str((s.metadata as Json | undefined)?.userId),
  }
}

export function toInvoice(i: Json): ProviderInvoice {
  const parent = (i.parent as Json | undefined)?.subscription_details as Json | undefined
  return {
    id: str(i.id)!,
    customerId: ref(i.customer)!,
    subscriptionId: ref(i.subscription) ?? ref(parent?.subscription),
    status: str(i.status) ?? "unknown",
    amountMinor: num(i.amount_paid) ?? num(i.amount_due) ?? 0,
    currency: str(i.currency) ?? "usd",
    periodStart: date(i.period_start),
    periodEnd: date(i.period_end),
  }
}

/** Stripe over its REST API (no SDK, so nothing extra to bundle or audit). */
export class StripeBilling implements BillingProvider {
  readonly name = "stripe"

  constructor(
    private readonly secretKey: string,
    private readonly webhookSecret: string,
    private readonly apiBase = "https://api.stripe.com",
  ) {}

  private async request(
    method: "GET" | "POST" | "DELETE",
    path: string,
    params: Json = {},
    idempotencyKey?: string,
  ): Promise<Json> {
    const body = encode(params)
    const url = `${this.apiBase}/v1${path}${method === "GET" && body.size ? `?${body}` : ""}`
    let res: Response
    try {
      res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${this.secretKey}`,
          ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        },
        body: method === "POST" ? body : undefined,
        signal: AbortSignal.timeout(15_000),
      })
    } catch {
      throw new AppError("PAYMENT_PROVIDER_ERROR")
    }
    const json = (await res.json().catch(() => ({}))) as Json
    if (res.status === 404) return { __notFound: true }
    if (!res.ok) throw new AppError("PAYMENT_PROVIDER_ERROR")
    return json
  }

  async createCustomer({ email, userId }: { email: string; userId: string }) {
    const customer = await this.request(
      "POST",
      "/customers",
      { email, metadata: { userId } },
      `customer-${userId}`,
    )
    return str(customer.id)!
  }

  async createCheckout(input: Parameters<BillingProvider["createCheckout"]>[0]) {
    const session = await this.request(
      "POST",
      "/checkout/sessions",
      {
        mode: "subscription",
        customer: input.customerId,
        client_reference_id: input.userId,
        line_items: { 0: { price: input.priceId, quantity: 1 } },
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        metadata: { userId: input.userId },
        subscription_data: { metadata: { userId: input.userId } },
      },
      input.idempotencyKey,
    )
    const url = str(session.url)
    if (!url) throw new AppError("PAYMENT_PROVIDER_ERROR")
    return url
  }

  async createPortal({ customerId, returnUrl }: { customerId: string; returnUrl: string }) {
    const session = await this.request("POST", "/billing_portal/sessions", {
      customer: customerId,
      return_url: returnUrl,
    })
    const url = str(session.url)
    if (!url) throw new AppError("PAYMENT_PROVIDER_ERROR")
    return url
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>) {
    const header = headers["stripe-signature"]
    const value = Array.isArray(header) ? header[0] : header
    if (!value) throw new AppError("FORBIDDEN")
    const parts = value.split(",").map((p) => p.split("=") as [string, string])
    const timestamp = Number(parts.find(([k]) => k === "t")?.[1])
    const signatures = parts.filter(([k]) => k === "v1").map(([, v]) => v)
    if (!Number.isFinite(timestamp) || !signatures.length) throw new AppError("FORBIDDEN")
    if (Math.abs(Date.now() / 1000 - timestamp) > TOLERANCE_SECONDS) throw new AppError("FORBIDDEN")

    const expected = createHmac("sha256", this.webhookSecret)
      .update(`${timestamp}.`)
      .update(rawBody)
      .digest()
    const valid = signatures.some((s) => {
      const given = Buffer.from(s, "hex")
      return given.length === expected.length && timingSafeEqual(given, expected)
    })
    if (!valid) throw new AppError("FORBIDDEN")

    let event: Json
    try {
      event = JSON.parse(rawBody.toString("utf8")) as Json
    } catch {
      throw new AppError("VALIDATION_FAILED")
    }
    const object = (event.data as Json | undefined)?.object as Json | undefined
    if (!str(event.id) || !str(event.type) || !object) throw new AppError("VALIDATION_FAILED")
    return { id: str(event.id)!, type: str(event.type)!, object } satisfies ProviderEvent
  }

  async getSubscription(id: string) {
    const s = await this.request("GET", `/subscriptions/${encodeURIComponent(id)}`)
    return s.__notFound ? null : toSubscription(s)
  }

  async listSubscriptions(customerId: string) {
    const list = await this.request("GET", "/subscriptions", {
      customer: customerId,
      status: "all",
      limit: 20,
    })
    return ((list.data as Json[] | undefined) ?? []).map(toSubscription)
  }

  async cancelSubscription(id: string) {
    await this.request("DELETE", `/subscriptions/${encodeURIComponent(id)}`)
  }

  async deleteCustomer(customerId: string) {
    await this.request("DELETE", `/customers/${encodeURIComponent(customerId)}`)
  }
}
