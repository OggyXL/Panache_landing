/** A provider's subscription, as the provider reports it now. */
export type ProviderSubscription = {
  id: string
  customerId: string
  status: string
  priceId?: string
  currentPeriodEnd?: Date
  cancelAtPeriodEnd: boolean
  /** Our user ID, when we attached it at checkout. */
  userId?: string
}

export type ProviderEvent = {
  id: string
  type: string
  /** The event's object, as sent. Used only to find which records to re-read from the provider. */
  object: Record<string, unknown>
}

export type ProviderInvoice = {
  id: string
  customerId: string
  subscriptionId?: string
  status: string
  amountMinor: number
  currency: string
  periodStart?: Date
  periodEnd?: Date
}

/**
 * Payment provider. The browser is only ever redirected to the provider; plan changes happen
 * only from verified webhooks and from reading the provider's own records (never redirects).
 */
export interface BillingProvider {
  readonly name: string
  createCustomer(input: { email: string; userId: string }): Promise<string>
  createCheckout(input: {
    customerId: string
    userId: string
    priceId: string
    successUrl: string
    cancelUrl: string
    idempotencyKey: string
  }): Promise<string>
  createPortal(input: { customerId: string; returnUrl: string }): Promise<string>
  /** Verify signature and timestamp; throws if either is wrong. */
  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): ProviderEvent
  getSubscription(id: string): Promise<ProviderSubscription | null>
  listSubscriptions(customerId: string): Promise<ProviderSubscription[]>
  cancelSubscription(id: string): Promise<void>
  /** Stop holding personal data at the provider (on account deletion). */
  deleteCustomer(customerId: string): Promise<void>
}
